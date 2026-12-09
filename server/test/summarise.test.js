import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";

process.env.GROQ_API_KEY = "test-key";
process.env.SUMMARY_DAILY_LIMIT = "3";

const { Book } = await import("../src/models/Book.js");
const { SummaryUsage, utcDayKey } = await import("../src/models/SummaryUsage.js");
const { startTestServer } = await import("./helpers.js");

const realFetch = globalThis.fetch;
let groqCalls = 0;
let groqMode = "ok";

/** Fake Groq streaming endpoint; everything else goes to the real fetch. */
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://api.groq.com")) {
    groqCalls += 1;
    if (groqMode === "fail") {
      return new Response("upstream down", { status: 500 });
    }
    const lines = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: "- First point\n" } }] })}`,
      "data: {malformed",
      `data: ${JSON.stringify({ choices: [{ delta: { content: "- Second point" } }] })}`,
      "data: [DONE]",
      "",
    ].join("\n");
    return new Response(lines, { status: 200, headers: { "Content-Type": "text/event-stream" } });
  }
  return realFetch(url, init);
};

let api;
let withNotesId;
let emptyId;

function parseSse(text) {
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const event = /event: (.*)/.exec(block)?.[1];
      const data = /data: (.*)/.exec(block)?.[1];
      return { event, data: data ? JSON.parse(data) : null };
    });
}

before(async () => {
  api = await startTestServer("book-club-notes-test-summarise");
});

beforeEach(async () => {
  groqCalls = 0;
  groqMode = "ok";
  await Book.deleteMany({});
  await SummaryUsage.deleteMany({});
  const [a, b] = await Book.create([
    { title: "With", author: "A", genre: "Fiction", notes: [{ text: "one" }, { text: "two" }] },
    { title: "Empty", author: "B", genre: "Fiction" },
  ]);
  withNotesId = String(a._id);
  emptyId = String(b._id);
});

after(async () => {
  globalThis.fetch = realFetch;
  await api.stop();
});

describe("summarise", () => {
  it("usage starts at 0 of limit", async () => {
    const res = await api.request("GET", "/api/summarise/usage");
    assert.equal(res.status, 200);
    assert.equal(res.data.count, 0);
    assert.equal(res.data.limit, 3);
    assert.equal(res.data.remaining, 3);
  });

  it("skips books with no notes without calling the LLM or counting usage", async () => {
    const res = await api.request("POST", `/api/books/${emptyId}/summarise`);
    assert.equal(res.status, 200);
    assert.equal(res.data.skipped, true);
    assert.equal(groqCalls, 0);
    const usage = await api.request("GET", "/api/summarise/usage");
    assert.equal(usage.data.count, 0);
  });

  it("returns 404 for unknown and malformed book ids", async () => {
    for (const id of ["000000000000000000000000", "nope"]) {
      const res = await api.request("POST", `/api/books/${id}/summarise`);
      assert.equal(res.status, 404);
    }
  });

  it("streams chunks, ignores malformed upstream data and increments usage", async () => {
    const res = await api.request("POST", `/api/books/${withNotesId}/summarise`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/event-stream/);
    const events = parseSse(res.text);
    assert.equal(events[0].event, "meta");
    assert.equal(events[0].data.noteCount, 2);
    const chunks = events.filter((e) => e.event === "chunk");
    assert.equal(chunks.length, 2);
    const done = events.find((e) => e.event === "done");
    assert.equal(done.data.text, "- First point\n- Second point");
    assert.equal(done.data.usage.count, 1);
    assert.equal(done.data.usage.remaining, 2);
  });

  it("returns 429 once the daily limit is reached", async () => {
    await SummaryUsage.create({ day: utcDayKey(), count: 3 });
    const res = await api.request("POST", `/api/books/${withNotesId}/summarise`);
    assert.equal(res.status, 429);
    assert.equal(res.data.error, "SUMMARY_LIMIT");
    assert.equal(groqCalls, 0);
  });

  it("returns 502 JSON and refunds usage when the LLM fails", async () => {
    groqMode = "fail";
    const res = await api.request("POST", `/api/books/${withNotesId}/summarise`);
    assert.equal(res.status, 502);
    assert.equal(res.data.error, "SUMMARY_UPSTREAM");
    assert.doesNotMatch(res.data.message, /upstream down/, "no upstream body leaked");
    const usage = await api.request("GET", "/api/summarise/usage");
    assert.equal(usage.data.count, 0);
  });

  it("never exceeds the daily limit under parallel requests", async () => {
    await SummaryUsage.create({ day: utcDayKey(), count: 2 });
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        api.request("POST", `/api/books/${withNotesId}/summarise`),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 429, 429, 429, 429, 429]);
    assert.equal(groqCalls, 1);
    const usage = await api.request("GET", "/api/summarise/usage");
    assert.equal(usage.data.count, 3);
    assert.equal(usage.data.remaining, 0);
  });

  it("never exceeds the limit when the first summary of the day races", async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        api.request("POST", `/api/books/${withNotesId}/summarise`),
      ),
    );
    assert.equal(results.filter((r) => r.status === 200).length, 3);
    assert.equal(results.filter((r) => r.status === 429).length, 3);
    const usage = await api.request("GET", "/api/summarise/usage");
    assert.equal(usage.data.count, 3);
  });
});
