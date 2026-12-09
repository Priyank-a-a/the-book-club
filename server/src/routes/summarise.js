import { Router } from "express";
import { Book } from "../models/Book.js";
import { isValidObjectId, unknownBookPayload } from "../lib/notes.js";
import {
  assertSummaryConfigured,
  getSummaryUsage,
  openNotesSummaryStream,
  releaseSummarySlot,
  reserveSummarySlot,
} from "../lib/summarise.js";

const router = Router();

router.get("/summarise/usage", async (_req, res, next) => {
  try {
    const usage = await getSummaryUsage();
    res.json(usage);
  } catch (err) {
    next(err);
  }
});

function sendSummaryError(res, err) {
  const status = err.status || 500;
  if (status >= 500 && !err.code) {
    console.error(err);
  }
  const message =
    err.code || status < 500 ? err.message : "Summary failed. Please try again.";
  if (res.headersSent) {
    res.write(
      `event: error\ndata: ${JSON.stringify({
        error: err.code || "SUMMARY_ERROR",
        message,
      })}\n\n`,
    );
    return res.end();
  }
  return res.status(status).json({
    error: err.code || "SUMMARY_ERROR",
    message,
  });
}

router.post("/books/:id/summarise", async (req, res) => {
  let reserved = null;
  let completed = false;
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(404).json(unknownBookPayload());
    }

    const book = await Book.findById(id).lean();
    if (!book) {
      return res.status(404).json(unknownBookPayload());
    }

    const noteTexts = (book.notes || [])
      .map((n) => (n.text || "").trim())
      .filter(Boolean);

    if (noteTexts.length === 0) {
      return res.status(200).json({
        skipped: true,
        message: "No notes to summarise for this book.",
        bullets: [],
      });
    }

    assertSummaryConfigured();
    reserved = await reserveSummarySlot();
    const stream = await openNotesSummaryStream(noteTexts);

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    res.write(
      `event: meta\ndata: ${JSON.stringify({ bookId: id, noteCount: noteTexts.length })}\n\n`,
    );

    let full = "";
    for await (const chunk of stream) {
      full += chunk;
      res.write(`event: chunk\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    }

    completed = true;
    res.write(
      `event: done\ndata: ${JSON.stringify({ text: full, usage: reserved })}\n\n`,
    );
    res.end();
  } catch (err) {
    if (reserved && !completed) {
      await releaseSummarySlot(reserved.day).catch(() => {});
    }
    sendSummaryError(res, err);
  }
});

export default router;
