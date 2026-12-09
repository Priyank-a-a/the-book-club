import mongoose from "mongoose";

export const NOTE_MAX_LENGTH = 2000;

/** Upper bound for pinTime / videoPosition (24h) — intros are minutes long. */
export const MAX_MEDIA_SECONDS = 24 * 60 * 60;

const INVISIBLE_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g;

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/** Length in user-visible code points, so an emoji counts as one character. */
export function noteLength(text) {
  return [...String(text)].length;
}

/**
 * Validate note text for create/update.
 * Returns { ok: true, text } or { ok: false, status, error, message }.
 */
export function validateNoteText(raw) {
  if (raw === undefined || raw === null) {
    return {
      ok: false,
      status: 400,
      error: "Empty note",
      message: "Note text is required.",
    };
  }

  if (typeof raw !== "string") {
    return {
      ok: false,
      status: 400,
      error: "Invalid note",
      message: "Note text must be a string.",
    };
  }

  const text = raw.trim();

  if (!text.replace(INVISIBLE_CHARS, "").trim()) {
    return {
      ok: false,
      status: 400,
      error: "Empty note",
      message: "Note text cannot be empty.",
    };
  }

  if (noteLength(text) > NOTE_MAX_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: "Note too long",
      message: `Note text cannot exceed ${NOTE_MAX_LENGTH} characters.`,
    };
  }

  return { ok: true, text };
}

/** null/undefined = unpinned; otherwise a finite number of seconds in range. */
export function validatePinTime(raw) {
  if (raw === undefined || raw === null) {
    return { ok: true, pinTime: null };
  }
  if (
    typeof raw !== "number" ||
    !Number.isFinite(raw) ||
    raw < 0 ||
    raw > MAX_MEDIA_SECONDS
  ) {
    return {
      ok: false,
      status: 400,
      error: "Invalid pinTime",
      message: `pinTime must be null or a number of seconds between 0 and ${MAX_MEDIA_SECONDS}.`,
    };
  }
  return { ok: true, pinTime: raw };
}

export function validatePosition(raw) {
  if (
    typeof raw !== "number" ||
    !Number.isFinite(raw) ||
    raw < 0 ||
    raw > MAX_MEDIA_SECONDS
  ) {
    return {
      ok: false,
      status: 400,
      error: "Invalid position",
      message: `Position must be a number of seconds between 0 and ${MAX_MEDIA_SECONDS}.`,
    };
  }
  return { ok: true, position: raw };
}

export function formatNote(n) {
  return {
    id: String(n._id),
    text: n.text,
    pinTime: n.pinTime ?? null,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  };
}

export function unknownBookPayload() {
  return {
    error: "Unknown book ID",
    message: "No book exists with that ID.",
  };
}

export function unknownNotePayload() {
  return {
    error: "Unknown note ID",
    message: "No note exists with that ID for this book.",
  };
}
