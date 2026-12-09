import express from "express";
import cors from "cors";
import { CLIENT_ORIGIN } from "./config.js";
import healthRouter from "./routes/health.js";
import booksRouter from "./routes/books.js";
import summariseRouter from "./routes/summarise.js";

function isAllowedOrigin(origin) {
  if (!origin) return true; // same-origin / server-to-server / curl
  const allowlist = [
    CLIENT_ORIGIN,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ].filter(Boolean);
  if (allowlist.includes(origin)) return true;
  // Vercel preview + production URLs
  try {
    const host = new URL(origin).hostname;
    return host.endsWith(".vercel.app");
  } catch {
    return false;
  }
}

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        callback(null, isAllowedOrigin(origin));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "32kb" }));

  app.get("/", (_req, res) => {
    res.json({
      name: "Book Club Notes API",
      docs: "GET /api/health, GET /api/books, notes CRUD, POST /api/books/:id/summarise",
    });
  });

  app.use("/api", healthRouter);
  app.use("/api", booksRouter);
  app.use("/api", summariseRouter);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(err.status || 500).json({
      error: err.message || "Internal server error",
    });
  });

  return app;
}
