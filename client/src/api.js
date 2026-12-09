/**
 * Prefer same-origin `/api` (Vite proxy locally, Vercel rewrites in prod).
 * Only use VITE_API_BASE_URL if you intentionally call a remote API.
 */
const BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

const DEFAULT_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** Map technical failures to short, human-readable copy for the UI. */
export function friendlyError(err, fallback = "Something went wrong.") {
  if (!err) return fallback;
  if (typeof err === "string") return err;

  const status = err.status;
  const raw = err.message || fallback;

  if (!navigator.onLine) {
    return "You appear to be offline. Check your connection and try again.";
  }
  if (status === 0 || /network|failed to fetch|load failed/i.test(raw)) {
    return "Could not reach the server. Make sure the API is running, then try again.";
  }
  if (status === 404) {
    return err.body?.message || err.body?.error || raw || "Not found.";
  }
  if (status === 400) {
    return err.body?.message || err.body?.error || raw;
  }
  if (status >= 500) {
    return "The server hit a problem. Please try again in a moment.";
  }
  return raw || fallback;
}

async function parseResponse(res) {
  if (res.status === 204) {
    return null;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data.message || data.error || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }
  return data;
}

async function request(path, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });
    return await parseResponse(res);
  } catch (err) {
    if (err.name === "AbortError") {
      throw new ApiError(
        "Request timed out. Is the API running on port 4000?",
        0,
        null,
      );
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError(
      "Could not reach the server. Make sure the API is running, then try again.",
      0,
      null,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function apiGet(path) {
  return request(path);
}

export async function apiSend(method, path, body) {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
}

export function fetchBooks(genre = "all") {
  const query =
    genre === "fiction" || genre === "nonfiction" ? `?genre=${genre}` : "";
  return apiGet(`/api/books${query}`);
}

export function fetchBook(id) {
  return apiGet(`/api/books/${encodeURIComponent(id)}`);
}

export function createNote(bookId, payload) {
  return apiSend("POST", `/api/books/${encodeURIComponent(bookId)}/notes`, payload);
}

export function updateNote(bookId, noteId, payload) {
  return apiSend(
    "PATCH",
    `/api/books/${encodeURIComponent(bookId)}/notes/${encodeURIComponent(noteId)}`,
    payload,
  );
}

export function deleteNote(bookId, noteId) {
  return apiSend(
    "DELETE",
    `/api/books/${encodeURIComponent(bookId)}/notes/${encodeURIComponent(noteId)}`,
  );
}

export function saveVideoPosition(bookId, position) {
  return apiSend("PUT", `/api/books/${encodeURIComponent(bookId)}/position`, {
    position,
  });
}

export function fetchSummaryUsage() {
  return apiGet("/api/summarise/usage");
}

/**
 * Request a notes summary. Handles both JSON (no notes / errors) and SSE streams.
 * onChunk receives incremental text; returns { skipped, message, text, usage }.
 */
export async function summariseBook(bookId, { onChunk, signal } = {}) {
  const res = await fetch(
    `${BASE}/api/books/${encodeURIComponent(bookId)}/summarise`,
    {
      method: "POST",
      headers: { Accept: "text/event-stream, application/json" },
      signal,
    },
  );

  const contentType = res.headers.get("content-type") || "";

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(
      data.message || data.error || `Request failed (${res.status})`,
      res.status,
      data,
    );
  }

  if (contentType.includes("application/json")) {
    return res.json();
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  let usage = null;
  let skipped = false;
  let message = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const lines = part.split("\n");
      let event = "message";
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      let payload;
      try {
        payload = JSON.parse(dataLine);
      } catch {
        continue;
      }

      if (event === "chunk" && payload.text) {
        fullText += payload.text;
        onChunk?.(payload.text, fullText);
      } else if (event === "done") {
        fullText = payload.text || fullText;
        usage = payload.usage || usage;
      } else if (event === "error") {
        throw new ApiError(
          payload.message || "Summary failed",
          500,
          payload,
        );
      }
    }
  }

  return { skipped, message, text: fullText, usage };
}
