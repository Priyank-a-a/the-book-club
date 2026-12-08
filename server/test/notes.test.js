import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import http from "node:http";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Book } from "../src/models/Book.js";
import { SAMPLE_VIDEO_URL } from "../src/config.js";

const TEST_URI =
  process.env.MONGODB_TEST_URI ||
  "mongodb://127.0.0.1:27017/book-club-notes-test";

let server;
let baseUrl;
let bookId;

async function request(method, path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: res.status, data };
}

before(async () => {
  process.env.MONGODB_URI = TEST_URI;
  await mongoose.connect(TEST_URI);
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

beforeEach(async () => {
  await Book.deleteMany({});
  const book = await Book.create({
    title: "Test Book",
    author: "Test Author",
    genre: "Fiction",
    description: "For automated notes tests",
    videoUrl: SAMPLE_VIDEO_URL,
    notes: [],
    videoPosition: 0,
  });
  bookId = String(book._id);
});

after(async () => {
  await Book.deleteMany({});
  await mongoose.disconnect();
  await new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe("notes validation API", () => {
  it("rejects empty note text with clear JSON error", async () => {
    const res = await request("POST", `/api/books/${bookId}/notes`, {
      text: "   ",
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "Empty note");
    assert.match(res.data.message, /empty/i);

    const book = await Book.findById(bookId);
    assert.equal(book.notes.length, 0);
  });

  it("rejects notes over 2000 characters with clear JSON error", async () => {
    const res = await request("POST", `/api/books/${bookId}/notes`, {
      text: "a".repeat(2001),
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "Note too long");
    assert.match(res.data.message, /2000/);

    const book = await Book.findById(bookId);
    assert.equal(book.notes.length, 0);
  });

  it("rejects notes for unknown book ID with clear JSON error", async () => {
    const res = await request(
      "POST",
      "/api/books/000000000000000000000000/notes",
      { text: "Hello" },
    );
    assert.equal(res.status, 404);
    assert.equal(res.data.error, "Unknown book ID");
  });

  it("creates a valid note and returns it", async () => {
    const res = await request("POST", `/api/books/${bookId}/notes`, {
      text: "  A useful thought  ",
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.note.text, "A useful thought");
    assert.ok(res.data.note.id);

    const detail = await request("GET", `/api/books/${bookId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.book.notes.length, 1);
    assert.equal(detail.data.book.notes[0].text, "A useful thought");
  });

  it("updates and deletes a note", async () => {
    const created = await request("POST", `/api/books/${bookId}/notes`, {
      text: "Original",
    });
    const noteId = created.data.note.id;

    const updated = await request(
      "PATCH",
      `/api/books/${bookId}/notes/${noteId}`,
      { text: "Edited" },
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.data.note.text, "Edited");

    const deleted = await request(
      "DELETE",
      `/api/books/${bookId}/notes/${noteId}`,
    );
    assert.equal(deleted.status, 204);

    const detail = await request("GET", `/api/books/${bookId}`);
    assert.equal(detail.data.book.notes.length, 0);
  });
});
