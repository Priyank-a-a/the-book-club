import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

// Empty string is kept by dotenv, so a key in .env cannot leak into this test.
process.env.GROQ_API_KEY = "";

const { Book } = await import("../src/models/Book.js");
const { startTestServer } = await import("./helpers.js");

let api;
let bookId;

before(async () => {
  api = await startTestServer("book-club-notes-test-summarise-nokey");
  const book = await Book.create({
    title: "With",
    author: "A",
    genre: "Fiction",
    notes: [{ text: "one" }],
  });
  bookId = String(book._id);
});

after(async () => {
  await api.stop();
});

describe("summarise without GROQ_API_KEY", () => {
  it("returns 503 JSON before streaming and does not count usage", async () => {
    const res = await api.request("POST", `/api/books/${bookId}/summarise`);
    assert.equal(res.status, 503);
    assert.match(res.headers.get("content-type"), /application\/json/);
    assert.equal(res.data.error, "SUMMARY_UNAVAILABLE");
    assert.match(res.data.message, /not configured/i);

    const usage = await api.request("GET", "/api/summarise/usage");
    assert.equal(usage.data.count, 0);
  });
});
