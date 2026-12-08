import mongoose from "mongoose";

export const NOTE_MAX_LENGTH = 2000;

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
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

  if (!text) {
    return {
      ok: false,
      status: 400,
      error: "Empty note",
      message: "Note text cannot be empty.",
    };
  }

  if (text.length > NOTE_MAX_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: "Note too long",
      message: `Note text cannot exceed ${NOTE_MAX_LENGTH} characters.`,
    };
  }

  return { ok: true, text };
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
