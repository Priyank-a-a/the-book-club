import { vi } from "vitest";
import {
  ApiError,
  createNote,
  deleteNote,
  fetchBook,
  fetchBooks,
  friendlyError,
  saveVideoPosition,
  summariseBook,
  updateNote,
} from "./api.js";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sseResponse(chunks) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function stubFetch(impl) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("friendlyError", () => {
  it("returns fallback for empty errors and passes strings through", () => {
    expect(friendlyError(null, "fallback")).toBe("fallback");
    expect(friendlyError("plain text")).toBe("plain text");
  });

  it("maps network failures to a reachability message", () => {
    expect(friendlyError(new ApiError("x", 0))).toMatch(/could not reach/i);
    expect(friendlyError(new Error("Failed to fetch"))).toMatch(/could not reach/i);
  });

  it("uses server message for 400 and 404", () => {
    expect(
      friendlyError(new ApiError("raw", 400, { message: "Note text cannot be empty." })),
    ).toBe("Note text cannot be empty.");
    expect(
      friendlyError(new ApiError("raw", 404, { error: "Unknown book ID" })),
    ).toBe("Unknown book ID");
  });

  it("hides 5xx internals behind a generic message", () => {
    expect(friendlyError(new ApiError("stack trace", 500))).toMatch(/server hit a problem/i);
    expect(friendlyError(new ApiError("bad gateway", 503))).toMatch(/server hit a problem/i);
  });

  it("reports offline state when navigator is offline", () => {
    const spy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(friendlyError(new ApiError("x", 400))).toMatch(/offline/i);
    spy.mockRestore();
  });
});

describe("REST helpers", () => {
  it("fetchBooks only sends known genre filters", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({ books: [] }));
    await fetchBooks("fiction");
    await fetchBooks("nonfiction");
    await fetchBooks("all");
    await fetchBooks("<script>");
    const urls = fetchMock.mock.calls.map((c) => c[0]);
    expect(urls).toEqual([
      "/api/books?genre=fiction",
      "/api/books?genre=nonfiction",
      "/api/books",
      "/api/books",
    ]);
  });

  it("URL-encodes ids to prevent path injection", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({}));
    await fetchBook("../../etc");
    await updateNote("a/b", "c?d", { text: "x" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/books/..%2F..%2Fetc");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/books/a%2Fb/notes/c%3Fd");
  });

  it("sends JSON bodies with correct methods", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({ note: { id: "1" } }, 201));
    await createNote("b1", { text: "hi", pinTime: 3 });
    await updateNote("b1", "n1", { text: "edit" });
    await saveVideoPosition("b1", 12.5);

    const [, createOpts] = fetchMock.mock.calls[0];
    expect(createOpts.method).toBe("POST");
    expect(JSON.parse(createOpts.body)).toEqual({ text: "hi", pinTime: 3 });

    const [, patchOpts] = fetchMock.mock.calls[1];
    expect(patchOpts.method).toBe("PATCH");
    expect(JSON.parse(patchOpts.body)).toEqual({ text: "edit" });

    const [url, putOpts] = fetchMock.mock.calls[2];
    expect(url).toBe("/api/books/b1/position");
    expect(putOpts.method).toBe("PUT");
    expect(JSON.parse(putOpts.body)).toEqual({ position: 12.5 });
  });

  it("returns null for 204 responses", async () => {
    stubFetch(async () => new Response(null, { status: 204 }));
    await expect(deleteNote("b1", "n1")).resolves.toBeNull();
  });

  it("throws ApiError with status and body on non-OK responses", async () => {
    stubFetch(async () =>
      jsonResponse({ error: "Note too long", message: "Too long" }, 400),
    );
    const err = await createNote("b1", { text: "x" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.message).toBe("Too long");
    expect(err.body.error).toBe("Note too long");
  });

  it("handles non-JSON error bodies (e.g. HTML 502 page)", async () => {
    stubFetch(async () => new Response("<html>Bad gateway</html>", { status: 502 }));
    const err = await fetchBooks().catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.message).toBe("Request failed (502)");
  });

  it("converts network errors to ApiError status 0", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const err = await fetchBooks().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  it("times out hung requests after 15 seconds", async () => {
    vi.useFakeTimers();
    stubFetch(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            const e = new Error("aborted");
            e.name = "AbortError";
            reject(e);
          });
        }),
    );
    const pending = fetchBooks().catch((e) => e);
    await vi.advanceTimersByTimeAsync(15000);
    const err = await pending;
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/timed out/i);
    vi.useRealTimers();
  });
});

describe("summariseBook", () => {
  it("returns skipped JSON payload when there are no notes", async () => {
    stubFetch(async () =>
      jsonResponse({ skipped: true, message: "No notes to summarise for this book." }),
    );
    const result = await summariseBook("b1");
    expect(result.skipped).toBe(true);
  });

  it("streams chunks and returns final text + usage", async () => {
    stubFetch(async () =>
      sseResponse([
        'event: meta\ndata: {"noteCount":2}\n\n',
        'event: chunk\ndata: {"text":"- One\\n"}\n\n',
        'event: chunk\ndata: {"text":"- Two"}\n\nevent: done\ndata: {"text":"- One\\n- Two","usage":{"remaining":7,"limit":10}}\n\n',
      ]),
    );
    const onChunk = vi.fn();
    const result = await summariseBook("b1", { onChunk });
    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(onChunk).toHaveBeenLastCalledWith("- Two", "- One\n- Two");
    expect(result.text).toBe("- One\n- Two");
    expect(result.usage.remaining).toBe(7);
  });

  it("reassembles SSE events split across network chunks", async () => {
    stubFetch(async () =>
      sseResponse(['event: chu', 'nk\ndata: {"text":"Hel', 'lo"}\n', "\n"]),
    );
    const result = await summariseBook("b1");
    expect(result.text).toBe("Hello");
  });

  it("ignores malformed SSE JSON", async () => {
    stubFetch(async () =>
      sseResponse(['event: chunk\ndata: {not json\n\n', 'event: chunk\ndata: {"text":"ok"}\n\n']),
    );
    const result = await summariseBook("b1");
    expect(result.text).toBe("ok");
  });

  it("throws when the stream emits an error event", async () => {
    stubFetch(async () =>
      sseResponse(['event: error\ndata: {"message":"LLM request failed (502)"}\n\n']),
    );
    await expect(summariseBook("b1")).rejects.toThrow(/LLM request failed/);
  });

  it("throws ApiError for 429 daily limit", async () => {
    stubFetch(async () =>
      jsonResponse({ error: "SUMMARY_LIMIT", message: "Daily summary limit reached" }, 429),
    );
    const err = await summariseBook("b1").catch((e) => e);
    expect(err.status).toBe(429);
    expect(err.message).toMatch(/limit/i);
  });
});
