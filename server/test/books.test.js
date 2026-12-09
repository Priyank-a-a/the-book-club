import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { Book } from "../src/models/Book.js";
import { startTestServer } from "./helpers.js";

let api;
let fictionId;
let nonfictionId;

before(async () => {
  api = await startTestServer("book-club-notes-test-books");
});

beforeEach(async () => {
  await Book.deleteMany({});
  const [a, , c] = await Book.create([
    { title: "Zeta", author: "Z", genre: "Fiction", notes: [{ text: "n1" }] },
    { title: "Alpha", author: "A", genre: "Fiction" },
    { title: "Mid", author: "M", genre: "Nonfiction" },
  ]);
  fictionId = String(a._id);
  nonfictionId = String(c._id);
});

after(async () => {
  await api.stop();
});

describe("GET /api/books", () => {
  it("lists all books sorted by title with notesCount", async () => {
    const res = await api.request("GET", "/api/books");
    assert.equal(res.status, 200);
    assert.equal(res.data.count, 3);
    assert.deepEqual(
      res.data.books.map((b) => b.title),
      ["Alpha", "Mid", "Zeta"],
    );
    const zeta = res.data.books.find((b) => b.title === "Zeta");
    assert.equal(zeta.notesCount, 1);
    assert.equal(zeta.notes, undefined, "list must not leak full notes");
  });

  it("filters by genre case-insensitively", async () => {
    const fic = await api.request("GET", "/api/books?genre=FICTION");
    assert.equal(fic.data.count, 2);
    assert.ok(fic.data.books.every((b) => b.genre === "Fiction"));

    const non = await api.request("GET", "/api/books?genre=nonfiction");
    assert.equal(non.data.count, 1);
    assert.equal(non.data.books[0].genre, "Nonfiction");
  });

  it("ignores unknown or injected genre values", async () => {
    for (const q of ["?genre=poetry", "?genre[$ne]=x", "?genre=fiction&genre=nonfiction"]) {
      const res = await api.request("GET", `/api/books${q}`);
      assert.equal(res.status, 200, q);
      assert.equal(res.data.count, 3, q);
    }
  });
});

describe("GET /api/books/:id", () => {
  it("returns detail with notes", async () => {
    const res = await api.request("GET", `/api/books/${fictionId}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.book.title, "Zeta");
    assert.equal(res.data.book.notes.length, 1);
    assert.equal(res.data.book.notes[0].pinTime, null);
  });

  it("returns JSON 404 for malformed and unknown ids", async () => {
    for (const id of ["abc", "000000000000000000000000", "a".repeat(500)]) {
      const res = await api.request("GET", `/api/books/${id}`);
      assert.equal(res.status, 404, id);
      assert.equal(res.data.error, "Unknown book ID");
    }
  });
});

describe("notes edge cases", () => {
  it("stores valid pinTime and null as unpinned", async () => {
    const ok = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "pinned", pinTime: 12.5 },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.note.pinTime, 12.5);
    assert.ok(ok.data.note.createdAt);

    const unpinned = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "x", pinTime: null },
    });
    assert.equal(unpinned.status, 201);
    assert.equal(unpinned.data.note.pinTime, null);
  });

  it("rejects invalid pinTime values instead of silently unpinning", async () => {
    for (const pinTime of [-1, "5", 1e308, 86401, true]) {
      const r = await api.request("POST", `/api/books/${fictionId}/notes`, {
        body: { text: "x", pinTime },
      });
      assert.equal(r.status, 400, `pinTime ${pinTime}`);
      assert.equal(r.data.error, "Invalid pinTime");
    }
    const detail = await api.request("GET", `/api/books/${fictionId}`);
    assert.equal(detail.data.book.notes.length, 1, "nothing saved");
  });

  it("rejects invalid pinTime on PATCH", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "orig", pinTime: 3 },
    });
    const res = await api.request(
      "PATCH",
      `/api/books/${fictionId}/notes/${created.data.note.id}`,
      { body: { text: "orig", pinTime: -5 } },
    );
    assert.equal(res.status, 400);
  });

  it("rejects notes made only of zero-width characters", async () => {
    const res = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "\u200b\u200b\ufeff" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "Empty note");
  });

  it("counts emoji as one character each", async () => {
    const ok = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "😀".repeat(2000) },
    });
    assert.equal(ok.status, 201);
    const tooLong = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "😀".repeat(2001) },
    });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.data.error, "Note too long");
  });

  it("PATCH with text only preserves pinTime", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "orig", pinTime: 42 },
    });
    const id = created.data.note.id;
    const res = await api.request("PATCH", `/api/books/${fictionId}/notes/${id}`, {
      body: { text: "edited" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.note.text, "edited");
    assert.equal(res.data.note.pinTime, 42);
  });

  it("PATCH with explicit pinTime null unpins", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "orig", pinTime: 7 },
    });
    const res = await api.request(
      "PATCH",
      `/api/books/${fictionId}/notes/${created.data.note.id}`,
      { body: { text: "orig", pinTime: null } },
    );
    assert.equal(res.data.note.pinTime, null);
  });

  it("PATCH rejects empty text and leaves note unchanged", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "keep" },
    });
    const res = await api.request(
      "PATCH",
      `/api/books/${fictionId}/notes/${created.data.note.id}`,
      { body: { text: "  " } },
    );
    assert.equal(res.status, 400);
    const detail = await api.request("GET", `/api/books/${fictionId}`);
    assert.ok(detail.data.book.notes.some((n) => n.text === "keep"));
  });

  it("cannot edit or delete a note through another book's id", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "mine" },
    });
    const noteId = created.data.note.id;
    const patch = await api.request("PATCH", `/api/books/${nonfictionId}/notes/${noteId}`, {
      body: { text: "hijack" },
    });
    assert.equal(patch.status, 404);
    assert.equal(patch.data.error, "Unknown note ID");
    const del = await api.request("DELETE", `/api/books/${nonfictionId}/notes/${noteId}`);
    assert.equal(del.status, 404);
  });

  it("DELETE twice returns 404 the second time", async () => {
    const created = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "bye" },
    });
    const path = `/api/books/${fictionId}/notes/${created.data.note.id}`;
    assert.equal((await api.request("DELETE", path)).status, 204);
    assert.equal((await api.request("DELETE", path)).status, 404);
  });

  it("returns 400 JSON for malformed JSON body", async () => {
    const res = await api.request("POST", `/api/books/${fictionId}/notes`, {
      raw: "{text:",
      headers: { "Content-Type": "application/json" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "Invalid JSON");
    assert.doesNotMatch(res.data.message, /position|property/i, "no parser internals");
  });

  it("returns 413 JSON for bodies over 32kb", async () => {
    const res = await api.request("POST", `/api/books/${fictionId}/notes`, {
      body: { text: "a".repeat(40000) },
    });
    assert.equal(res.status, 413);
    assert.equal(res.data.error, "Payload too large");
  });

  it("handles parallel edits and deletes on the same book without 500s", async () => {
    const created = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        api.request("POST", `/api/books/${nonfictionId}/notes`, {
          body: { text: `n${i}`, pinTime: i },
        }),
      ),
    );
    const ids = created.map((r) => r.data.note.id);
    const base = `/api/books/${nonfictionId}/notes`;
    const results = await Promise.all([
      ...ids.slice(0, 5).map((id) =>
        api.request("PATCH", `${base}/${id}`, { body: { text: `edited ${id}` } }),
      ),
      ...ids.slice(5).map((id) => api.request("DELETE", `${base}/${id}`)),
      api.request("PATCH", `${base}/${ids[5]}`, { body: { text: "racing a delete" } }),
    ]);
    for (const r of results) {
      assert.ok([200, 204, 404].includes(r.status), `unexpected ${r.status}: ${r.text}`);
    }

    const detail = await api.request("GET", `/api/books/${nonfictionId}`);
    const notes = detail.data.book.notes;
    assert.equal(notes.length, 5);
    for (const n of notes) {
      assert.equal(n.text, `edited ${n.id}`);
      assert.notEqual(n.pinTime, null, "pinTime preserved by text edit");
    }
  });

  it("handles 30 parallel creates without losing notes", async () => {
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        api.request("POST", `/api/books/${nonfictionId}/notes`, {
          body: { text: `p${i}` },
        }),
      ),
    );
    assert.ok(results.every((r) => r.status === 201));
    const detail = await api.request("GET", `/api/books/${nonfictionId}`);
    assert.equal(detail.data.book.notes.length, 30);
  });
});

describe("PUT /api/books/:id/position", () => {
  it("saves and returns position; detail reflects it", async () => {
    const res = await api.request("PUT", `/api/books/${fictionId}/position`, {
      body: { position: 33.25 },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.videoPosition, 33.25);
    const detail = await api.request("GET", `/api/books/${fictionId}`);
    assert.equal(detail.data.book.videoPosition, 33.25);
  });

  it("accepts 0 to reset", async () => {
    const res = await api.request("PUT", `/api/books/${fictionId}/position`, {
      body: { position: 0 },
    });
    assert.equal(res.data.videoPosition, 0);
  });

  it("rejects negative, missing, non-numeric and coercible positions", async () => {
    for (const body of [
      { position: -1 },
      {},
      { position: "abc" },
      { position: "12" },
      { position: "" },
      { position: null },
      { position: true },
      { position: [] },
      { position: 1e308 },
    ]) {
      const res = await api.request("PUT", `/api/books/${fictionId}/position`, { body });
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.data.error, "Invalid position");
    }
  });

  it("returns 404 for unknown book", async () => {
    const res = await api.request(
      "PUT",
      "/api/books/000000000000000000000000/position",
      { body: { position: 5 } },
    );
    assert.equal(res.status, 404);
  });
});

describe("CORS", () => {
  it("allows the configured client origin and blocks unknown origins", async () => {
    const ok = await api.request("GET", "/api/books", {
      headers: { Origin: "http://localhost:5173" },
    });
    assert.equal(ok.headers.get("access-control-allow-origin"), "http://localhost:5173");

    for (const origin of ["https://evil.com", "https://evil-attacker.vercel.app", "null"]) {
      const bad = await api.request("GET", "/api/books", { headers: { Origin: origin } });
      assert.equal(bad.headers.get("access-control-allow-origin"), null, origin);
    }
  });
});

describe("unknown API routes", () => {
  it("return JSON 404 instead of an HTML page", async () => {
    for (const [method, path] of [
      ["GET", "/api/nope"],
      ["PUT", "/api/books"],
    ]) {
      const res = await api.request(method, path);
      assert.equal(res.status, 404);
      assert.match(res.headers.get("content-type"), /application\/json/);
      assert.equal(res.data.error, "Not found");
    }
  });
});
