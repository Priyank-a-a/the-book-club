import express from "express";
import cors from "cors";
import { CLIENT_ORIGIN } from "./config.js";
import healthRouter from "./routes/health.js";
import booksRouter from "./routes/books.js";
import summariseRouter from "./routes/summarise.js";

function allowedOrigins() {
  const list = [
    ...String(CLIENT_ORIGIN || "")
      .split(",")
      .map((o) => o.trim().replace(/\/$/, "")),
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ];
  // Set automatically by Vercel for the current deployment.
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`);
  return list.filter(Boolean);
}

function isAllowedOrigin(origin) {
  if (!origin) return true; // same-origin / server-to-server / curl
  return allowedOrigins().includes(origin);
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

  app.use("/api", (req, res) => {
    res.status(404).json({
      error: "Not found",
      message: `No API route for ${req.method} ${req.originalUrl.split("?")[0]}.`,
    });
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({
        error: "Invalid JSON",
        message: "Request body is not valid JSON.",
      });
    }
    if (err.type === "entity.too.large") {
      return res.status(413).json({
        error: "Payload too large",
        message: "Request body is too large.",
      });
    }
    const status = err.status || err.statusCode || 500;
    if (status < 500 && err.expose) {
      return res.status(status).json({ error: err.message });
    }
    res.status(500).json({
      error: "Internal server error",
      message: "Something went wrong on the server.",
    });
  });

  return app;
}
