import { Router } from "express";
import mongoose from "mongoose";
import { Book } from "../models/Book.js";
import {
  formatNote,
  isValidObjectId,
  unknownBookPayload,
  unknownNotePayload,
  validateNoteText,
  validatePinTime,
  validatePosition,
} from "../lib/notes.js";

const router = Router();

function formatBookSummary(b) {
  return {
    id: String(b._id),
    title: b.title,
    author: b.author,
    genre: b.genre,
    description: b.description,
    videoUrl: b.videoUrl,
    videoPosition: b.videoPosition,
    notesCount: Array.isArray(b.notes) ? b.notes.length : 0,
  };
}

function formatBookDetail(b) {
  return {
    id: String(b._id),
    title: b.title,
    author: b.author,
    genre: b.genre,
    description: b.description,
    videoUrl: b.videoUrl,
    videoPosition: b.videoPosition,
    notes: Array.isArray(b.notes) ? b.notes.map(formatNote) : [],
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function sendUnknownBook(res) {
  return res.status(404).json(unknownBookPayload());
}

function sendValidationError(res, validated) {
  return res.status(validated.status).json({
    error: validated.error,
    message: validated.message,
  });
}

/** After a note-scoped update matched nothing, report whether the book or the note is missing. */
async function sendMissingBookOrNote(res, bookId) {
  const exists = await Book.exists({ _id: bookId });
  if (!exists) return sendUnknownBook(res);
  return res.status(404).json(unknownNotePayload());
}

router.get("/books", async (req, res, next) => {
  try {
    const genre = String(req.query.genre || "").toLowerCase();
    const filter = {};
    if (genre === "fiction") filter.genre = "Fiction";
    if (genre === "nonfiction") filter.genre = "Nonfiction";

    const books = await Book.find(filter)
      .select("title author genre description videoUrl videoPosition notes createdAt")
      .sort({ title: 1 })
      .lean();

    res.json({
      count: books.length,
      books: books.map(formatBookSummary),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/books/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendUnknownBook(res);
    }

    const book = await Book.findById(id).lean();
    if (!book) {
      return sendUnknownBook(res);
    }

    res.json({ book: formatBookDetail(book) });
  } catch (err) {
    next(err);
  }
});

router.post("/books/:id/notes", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendUnknownBook(res);
    }

    const validated = validateNoteText(req.body?.text);
    if (!validated.ok) {
      return sendValidationError(res, validated);
    }
    const pin = validatePinTime(req.body?.pinTime);
    if (!pin.ok) {
      return sendValidationError(res, pin);
    }

    // Atomic $push so concurrent writers on the same book never conflict.
    const noteId = new mongoose.Types.ObjectId();
    const book = await Book.findByIdAndUpdate(
      id,
      { $push: { notes: { _id: noteId, text: validated.text, pinTime: pin.pinTime } } },
      { new: true, runValidators: true },
    ).lean();
    if (!book) {
      return sendUnknownBook(res);
    }

    const created = book.notes.find((n) => String(n._id) === String(noteId));
    res.status(201).json({ note: formatNote(created) });
  } catch (err) {
    next(err);
  }
});

router.patch("/books/:id/notes/:noteId", async (req, res, next) => {
  try {
    const { id, noteId } = req.params;
    if (!isValidObjectId(id)) {
      return sendUnknownBook(res);
    }
    if (!isValidObjectId(noteId)) {
      return res.status(404).json(unknownNotePayload());
    }

    const validated = validateNoteText(req.body?.text);
    if (!validated.ok) {
      return sendValidationError(res, validated);
    }

    const set = {
      "notes.$.text": validated.text,
      "notes.$.updatedAt": new Date(),
    };
    // pinTime only changes when the client explicitly sends it.
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "pinTime")) {
      const pin = validatePinTime(req.body.pinTime);
      if (!pin.ok) {
        return sendValidationError(res, pin);
      }
      set["notes.$.pinTime"] = pin.pinTime;
    }

    const book = await Book.findOneAndUpdate(
      { _id: id, "notes._id": noteId },
      { $set: set },
      { new: true, runValidators: true },
    ).lean();
    if (!book) {
      return sendMissingBookOrNote(res, id);
    }

    const note = book.notes.find((n) => String(n._id) === String(noteId));
    res.json({ note: formatNote(note) });
  } catch (err) {
    next(err);
  }
});

router.delete("/books/:id/notes/:noteId", async (req, res, next) => {
  try {
    const { id, noteId } = req.params;
    if (!isValidObjectId(id)) {
      return sendUnknownBook(res);
    }
    if (!isValidObjectId(noteId)) {
      return res.status(404).json(unknownNotePayload());
    }

    const book = await Book.findOneAndUpdate(
      { _id: id, "notes._id": noteId },
      { $pull: { notes: { _id: noteId } } },
    ).lean();
    if (!book) {
      return sendMissingBookOrNote(res, id);
    }

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/** Save demo-reader video playback position (seconds). */
router.put("/books/:id/position", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return sendUnknownBook(res);
    }

    const validated = validatePosition(req.body?.position);
    if (!validated.ok) {
      return sendValidationError(res, validated);
    }

    const book = await Book.findByIdAndUpdate(
      id,
      { videoPosition: validated.position },
      { new: true },
    ).lean();

    if (!book) {
      return sendUnknownBook(res);
    }

    res.json({
      id: String(book._id),
      videoPosition: book.videoPosition,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
