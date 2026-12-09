import {
  GROQ_API_KEY,
  GROQ_MODEL,
  SUMMARY_DAILY_LIMIT,
} from "../config.js";
import { SummaryUsage, utcDayKey } from "../models/SummaryUsage.js";

export async function getSummaryUsage() {
  const day = utcDayKey();
  const doc = await SummaryUsage.findOne({ day }).lean();
  const count = doc?.count || 0;
  return {
    day,
    count,
    limit: SUMMARY_DAILY_LIMIT,
    remaining: Math.max(0, SUMMARY_DAILY_LIMIT - count),
  };
}

export async function assertWithinSummaryLimit() {
  const usage = await getSummaryUsage();
  if (usage.count >= SUMMARY_DAILY_LIMIT) {
    const err = new Error(
      `Daily summary limit reached (${SUMMARY_DAILY_LIMIT} per day). Try again tomorrow.`,
    );
    err.status = 429;
    err.code = "SUMMARY_LIMIT";
    throw err;
  }
  return usage;
}

export async function incrementSummaryUsage() {
  const day = utcDayKey();
  const doc = await SummaryUsage.findOneAndUpdate(
    { day },
    { $inc: { count: 1 } },
    { upsert: true, new: true },
  );
  return {
    day,
    count: doc.count,
    limit: SUMMARY_DAILY_LIMIT,
    remaining: Math.max(0, SUMMARY_DAILY_LIMIT - doc.count),
  };
}

/**
 * Stream a short bullet summary of the given note texts via Groq.
 * Yields plain text chunks (caller writes them to the response).
 */
export async function* streamNotesSummary(noteTexts) {
  if (!GROQ_API_KEY) {
    const err = new Error(
      "GROQ_API_KEY is not configured on the server. Add it to .env / Vercel env.",
    );
    err.status = 503;
    throw err;
  }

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
    const err = new Error(
      `LLM request failed (${response.status}). ${detail.slice(0, 200)}`,
    );
    err.status = 502;
    throw err;
  }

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
