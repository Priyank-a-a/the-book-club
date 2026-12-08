/**
 * Vercel serverless entry — reuses the Express app.
 * Local API: npm run dev --prefix server
 */
import { createApp } from "../server/src/app.js";
import { connectDb } from "../server/src/db.js";
import { ensureSeeded } from "../server/src/seedLib.js";

const app = createApp();

let boot;
async function ensureReady() {
  if (!boot) {
    boot = (async () => {
      await connectDb();
      await ensureSeeded();
    })();
  }
  await boot;
}

export default async function handler(req, res) {
  try {
    await ensureReady();
  } catch (err) {
    console.error("API boot failed:", err);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: "Service unavailable",
        message:
          err.message ||
          "Could not connect to the database. Check MONGODB_URI on Vercel.",
      }),
    );
    return;
  }

  return app(req, res);
}
