import { connectDb } from "./db.js";
import { Book } from "./models/Book.js";
import { SAMPLE_VIDEO_URL } from "./config.js";

await connectDb();
const result = await Book.updateMany({}, { $set: { videoUrl: SAMPLE_VIDEO_URL } });
console.log("SAMPLE_VIDEO_URL:", SAMPLE_VIDEO_URL);
console.log(`Updated ${result.modifiedCount} of ${result.matchedCount} books.`);
process.exit(0);
