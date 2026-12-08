import { Router } from "express";
import { Book } from "../models/Book.js";
import {
  formatNote,
  isValidObjectId,
  unknownBookPayload,
  unknownNotePayload,
  validateNoteText,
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
      return res.status(validated.status).json({
        error: validated.error,
        message: validated.message,
      });
    }

    const book = await Book.findById(id);
    if (!book) {
      return sendUnknownBook(res);
    }

    const note = {
      text: validated.text,
      pinTime:
        typeof req.body?.pinTime === "number" && req.body.pinTime >= 0
          ? req.body.pinTime
          : null,
    };

    book.notes.push(note);
    await book.save();

    const created = book.notes[book.notes.length - 1];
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
      return res.status(validated.status).json({
        error: validated.error,
        message: validated.message,
      });
    }

    const book = await Book.findById(id);
    if (!book) {
      return sendUnknownBook(res);
    }

    const note = book.notes.id(noteId);
    if (!note) {
      return res.status(404).json(unknownNotePayload());
    }

    note.text = validated.text;
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "pinTime")) {
      note.pinTime =
        typeof req.body.pinTime === "number" && req.body.pinTime >= 0
          ? req.body.pinTime
          : null;
    }

    await book.save();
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

    const book = await Book.findById(id);
    if (!book) {
      return sendUnknownBook(res);
    }

    const note = book.notes.id(noteId);
    if (!note) {
      return res.status(404).json(unknownNotePayload());
    }

    note.deleteOne();
    await book.save();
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

    const raw = req.body?.position;
    const position = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(position) || position < 0) {
      return res.status(400).json({
        error: "Invalid position",
        message: "Position must be a number of seconds greater than or equal to 0.",
      });
    }

    const book = await Book.findByIdAndUpdate(
      id,
      { videoPosition: position },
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
