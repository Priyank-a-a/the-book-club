import { Book } from "./models/Book.js";
import { SEED_BOOKS } from "./data/seedBooks.js";

/**
 * Insert the five assignment books when the collection is empty.
 * Safe to call on every cold start (no-op if books already exist).
 */
export async function ensureSeeded() {
  const existing = await Book.countDocuments();
  if (existing > 0) {
    return { seeded: false, count: existing };
  }

  const created = await Book.insertMany(
    SEED_BOOKS.map((book) => ({
      ...book,
      notes: [],
      videoPosition: 0,
    })),
  );

  console.log(`Auto-seeded ${created.length} books.`);
  return { seeded: true, count: created.length };
}
