import { connectDb } from "./db.js";
import { ensureSeeded } from "./seedLib.js";
import { Book } from "./models/Book.js";

async function seed() {
  await connectDb();
  const result = await ensureSeeded();

  if (!result.seeded) {
    console.log(`Database already has ${result.count} book(s). Skipping seed.`);
    console.log("To re-seed, drop the books collection first, then run again.");
  } else {
    const books = await Book.find().sort({ title: 1 });
    console.log(`Seeded ${books.length} books (notes empty).`);
    books.forEach((b) => {
      console.log(`  - [${b.genre}] ${b.title} (${b._id})`);
    });
  }

  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
