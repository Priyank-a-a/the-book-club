import {
  GROQ_API_KEY,
  GROQ_MODEL,
  SUMMARY_DAILY_LIMIT,
} from "../config.js";
import { SummaryUsage, utcDayKey } from "../models/SummaryUsage.js";

function usagePayload(day, count) {
  return {
    day,
    count,
    limit: SUMMARY_DAILY_LIMIT,
    remaining: Math.max(0, SUMMARY_DAILY_LIMIT - count),
  };
}

function limitError() {
  const err = new Error(
    `Daily summary limit reached (${SUMMARY_DAILY_LIMIT} per day). Try again tomorrow.`,
  );
  err.status = 429;
  err.code = "SUMMARY_LIMIT";
  return err;
}

export async function getSummaryUsage() {
  const day = utcDayKey();
  const doc = await SummaryUsage.findOne({ day }).lean();
  return usagePayload(day, doc?.count || 0);
}

/**
 * Atomically claim one summary for today. The count check and increment happen
 * in a single update so parallel requests cannot exceed the limit.
 */
export async function reserveSummarySlot() {
  const day = utcDayKey();
  await SummaryUsage.init(); // unique index on `day` must exist before upserting
  try {
    const doc = await SummaryUsage.findOneAndUpdate(
      { day, count: { $lt: SUMMARY_DAILY_LIMIT } },
      { $inc: { count: 1 } },
      { upsert: true, new: true },
    ).lean();
    return usagePayload(day, doc.count);
  } catch (err) {
    // Upsert hit the unique `day` index: today's doc exists and is at the limit.
    if (err.code === 11000) throw limitError();
    throw err;
  }
}

/** Give back a reserved slot when the summary could not be produced. */
export async function releaseSummarySlot(day) {
  await SummaryUsage.updateOne(
    { day, count: { $gt: 0 } },
    { $inc: { count: -1 } },
  );
}

export function assertSummaryConfigured() {
  if (!GROQ_API_KEY) {
    const err = new Error(
      "AI summaries are not configured on this server (missing GROQ_API_KEY).",
    );
    err.status = 503;
    err.code = "SUMMARY_UNAVAILABLE";
    throw err;
  }
}

/**
 * Open a streamed Groq completion for the given note texts.
 * Resolves once the upstream request succeeded (so callers can still send a
 * proper HTTP error status), then yields plain text chunks.
 */
export async function openNotesSummaryStream(noteTexts) {
  assertSummaryConfigured();

  const notesBlock = noteTexts
    .map((t, i) => `${i + 1}. ${t}`)
    .join("\n");

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        stream: true,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content:
              "You summarise a reader's book notes. Use ONLY the provided notes. Return at most 5 short bullet points. No intro or outro. Each bullet on its own line starting with '- '.",
          },
          {
            role: "user",
            content: `Summarise these notes into up to 5 bullet points:\n\n${notesBlock}`,
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`Groq request failed (${response.status}): ${detail.slice(0, 500)}`);
    const err = new Error(
      `The AI service is unavailable right now (upstream ${response.status}). Please try again later.`,
    );
    err.status = 502;
    err.code = "SUMMARY_UPSTREAM";
    throw err;
  }

  return readGroqStream(response);
}

async function* readGroqStream(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const json = JSON.parse(data);
        const piece = json.choices?.[0]?.delta?.content;
        if (piece) yield piece;
      } catch {
        // ignore malformed SSE chunks
      }
    }
  }
}
