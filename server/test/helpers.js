import http from "node:http";
import mongoose from "mongoose";

const MONGO_HOST = process.env.MONGODB_TEST_HOST || "mongodb://127.0.0.1:27017";

/** Each test file gets its own DB so `node --test` can run files in parallel. */
export async function startTestServer(dbName) {
  const uri = `${MONGO_HOST}/${dbName}`;
  process.env.MONGODB_URI = uri;
  await mongoose.connect(uri);
  const { createApp } = await import("../src/app.js");
  const server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, path, { body, raw, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (raw !== undefined) {
      init.body = raw;
    } else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`${baseUrl}${path}`, init);
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: res.status, headers: res.headers, data, text };
  }

  async function stop() {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  return { baseUrl, request, stop };
}
