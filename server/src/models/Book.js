import mongoose from "mongoose";
import { SAMPLE_VIDEO_URL } from "../config.js";

const noteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      // Route validation enforces 2000 code points; emoji use 2 UTF-16 units each.
      maxlength: 4000,
    },
    /** Video time in seconds when the note was pinned; null if unpinned. */
    pinTime: {
      type: Number,
      default: null,
      min: 0,
    },
  },
  { timestamps: true },
);

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    genre: {
      type: String,
      required: true,
      enum: ["Fiction", "Nonfiction"],
    },
    description: { type: String, default: "" },
    /** Shared sample MP4 for every book. */
    videoUrl: {
      type: String,
      default: SAMPLE_VIDEO_URL,
    },
    /** Demo-reader playback position in seconds. */
    videoPosition: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: [noteSchema],
      default: [],
    },
  },
  { timestamps: true },
);

export const Book = mongoose.models.Book || mongoose.model("Book", bookSchema);
