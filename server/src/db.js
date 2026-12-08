import mongoose from "mongoose";
import { MONGODB_URI } from "./config.js";

let connectionPromise = null;

export function getMongoUri() {
  return MONGODB_URI;
}

export async function connectDb() {
  if (!MONGODB_URI) {
    throw new Error(
      "MONGODB_URI is not set. Copy .env.example to .env and add your Atlas (or local) connection string.",
    );
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(MONGODB_URI)
      .then((conn) => {
        console.log("MongoDB connected");
        return conn.connection;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
}

export function dbReadyState() {
  // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
  return mongoose.connection.readyState;
}
