import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load root .env then server/.env (server overrides)
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

/**
 * Same sample MP4 for every book.
 * Default is a file in client/public (served by Vite / Vercel static).
 * Override with SAMPLE_VIDEO_URL if needed.
 */
export const SAMPLE_VIDEO_URL =
  process.env.SAMPLE_VIDEO_URL || "/videos/intro.mp4";

export const PORT = Number(process.env.PORT || 4000);
export const MONGODB_URI = process.env.MONGODB_URI || "";
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
