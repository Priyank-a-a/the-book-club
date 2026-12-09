import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_MEDIA_SECONDS,
  NOTE_MAX_LENGTH,
  formatNote,
  isValidObjectId,
  unknownBookPayload,
  validateNoteText,
  validatePinTime,
  validatePosition,
} from "../src/lib/notes.js";
import { utcDayKey } from "../src/models/SummaryUsage.js";

describe("validateNoteText", () => {
  it("rejects undefined/null as Empty note", () => {
    for (const raw of [undefined, null]) {
      const r = validateNoteText(raw);
      assert.equal(r.ok, false);
      assert.equal(r.status, 400);
      assert.equal(r.error, "Empty note");
    }
  });

  it("rejects non-strings as Invalid note", () => {
    for (const raw of [123, true, [], {}, { $gt: "" }]) {
      assert.equal(validateNoteText(raw).error, "Invalid note");
    }
  });

  it("rejects whitespace, tabs, newlines and NBSP", () => {
    for (const raw of ["", "   ", "\n\t ", "\u00a0\u00a0"]) {
      assert.equal(validateNoteText(raw).error, "Empty note");
    }
  });

  it("trims and accepts boundary length", () => {
    const r = validateNoteText(`  ${"a".repeat(NOTE_MAX_LENGTH)}  `);
    assert.equal(r.ok, true);
    assert.equal(r.text.length, NOTE_MAX_LENGTH);
  });

  it("rejects one character over the limit", () => {
    assert.equal(
      validateNoteText("a".repeat(NOTE_MAX_LENGTH + 1)).error,
      "Note too long",
    );
  });

  it("rejects zero-width-only text", () => {
    assert.equal(validateNoteText("\u200b\u200c\u200d\u2060\ufeff").error, "Empty note");
  });

  it("counts emoji as single characters", () => {
    assert.equal(validateNoteText("📚".repeat(NOTE_MAX_LENGTH)).ok, true);
    assert.equal(validateNoteText("📚".repeat(NOTE_MAX_LENGTH + 1)).error, "Note too long");
  });

  it("keeps inner newlines, unicode and HTML as plain text", () => {
    const text = "Line 1\nLine 2 — ünïcödé 📚 <b>bold</b>";
    assert.deepEqual(validateNoteText(text), { ok: true, text });
  });
});

describe("validatePinTime / validatePosition", () => {
  it("accepts null/undefined pinTime as unpinned and in-range numbers", () => {
    assert.deepEqual(validatePinTime(undefined), { ok: true, pinTime: null });
    assert.deepEqual(validatePinTime(null), { ok: true, pinTime: null });
    assert.deepEqual(validatePinTime(0), { ok: true, pinTime: 0 });
    assert.deepEqual(validatePinTime(MAX_MEDIA_SECONDS), { ok: true, pinTime: MAX_MEDIA_SECONDS });
  });

  it("rejects bad pinTime", () => {
    for (const raw of [-0.01, "5", true, NaN, Infinity, MAX_MEDIA_SECONDS + 1, {}]) {
      assert.equal(validatePinTime(raw).ok, false, String(raw));
    }
  });

  it("position must be a real in-range number (no coercion)", () => {
    assert.equal(validatePosition(12.5).ok, true);
    for (const raw of [undefined, null, "", "12", true, [], -1, NaN, 1e308]) {
      assert.equal(validatePosition(raw).ok, false, String(raw));
    }
  });
});

describe("helpers", () => {
  it("isValidObjectId accepts 24-hex ids and rejects junk", () => {
    assert.equal(isValidObjectId("000000000000000000000000"), true);
    assert.equal(isValidObjectId("abc"), false);
    assert.equal(isValidObjectId(""), false);
  });

  it("formatNote maps _id and defaults pinTime to null", () => {
    const n = formatNote({ _id: "x1", text: "t", createdAt: 1, updatedAt: 2 });
    assert.deepEqual(n, { id: "x1", text: "t", pinTime: null, createdAt: 1, updatedAt: 2 });
    assert.equal(formatNote({ _id: "x", text: "t", pinTime: 0 }).pinTime, 0);
  });

  it("unknownBookPayload has a stable error code", () => {
    assert.equal(unknownBookPayload().error, "Unknown book ID");
  });

  it("utcDayKey uses UTC calendar day", () => {
    assert.equal(utcDayKey(new Date("2026-12-08T23:59:59.999Z")), "2026-12-08");
    assert.equal(utcDayKey(new Date("2026-12-09T00:00:00.000Z")), "2026-12-09");
  });
});
