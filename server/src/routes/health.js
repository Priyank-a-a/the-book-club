import { Router } from "express";
import mongoose from "mongoose";
import { dbReadyState, getMongoUri } from "../db.js";

const router = Router();

router.get("/health", async (_req, res) => {
  const state = dbReadyState();
  const connected = state === 1;

  let pingOk = false;
  if (connected) {
    try {
      await mongoose.connection.db.admin().ping();
      pingOk = true;
    } catch {
      pingOk = false;
    }
  }

  const ok = connected && pingOk;
  res.status(ok ? 200 : 503).json({
    ok,
    service: "book-club-notes-api",
    mongo: {
      configured: Boolean(getMongoUri()),
      readyState: state,
      ping: pingOk,
    },
    timestamp: new Date().toISOString(),
  });
});

export default router;
