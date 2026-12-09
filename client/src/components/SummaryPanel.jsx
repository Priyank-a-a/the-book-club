import { useEffect, useState } from "react";
import {
  fetchSummaryUsage,
  friendlyError,
  summariseBook,
} from "../api.js";

function bulletsFromText(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 5);
}

export default function SummaryPanel({ bookId, notesCount }) {
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [streamText, setStreamText] = useState("");
  const [bullets, setBullets] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchSummaryUsage()
      .then((data) => {
        if (!cancelled) setUsage(data);
      })
      .catch(() => {
        // Non-blocking — summarise still works without a usage preload.
      });
    return () => {
      cancelled = true;
    };
  }, [bookId]);

  async function handleSummarise() {
    setError("");
    setInfo("");
    setStreamText("");
    setBullets([]);
    setLoading(true);
    try {
      const result = await summariseBook(bookId, {
        onChunk: (_chunk, full) => setStreamText(full),
      });

      if (result.skipped) {
        setInfo(result.message || "No notes to summarise for this book.");
        setBullets([]);
      } else {
        const parsed = bulletsFromText(result.text || streamText);
        setBullets(parsed);
        setStreamText(result.text || streamText);
      }

      if (result.usage) setUsage(result.usage);
      else {
        const next = await fetchSummaryUsage().catch(() => null);
        if (next) setUsage(next);
      }
    } catch (err) {
      setError(friendlyError(err, "Could not summarise notes."));
    } finally {
      setLoading(false);
    }
  }

  const remaining =
    usage && Number.isFinite(usage.remaining) ? usage.remaining : null;

  return (
    <section className="panel">
      <h2 className="panel-title">AI summary</h2>
      <p className="status video-caption">
        Summarise this book&apos;s notes into up to 5 bullets (server-side LLM,
        notes only). Limit: {usage?.limit ?? 10} per day for the demo reader.
      </p>

      <div className="form-row">
        <span className="char-count">
          {notesCount === 0
            ? "No notes yet"
            : `${notesCount} note${notesCount === 1 ? "" : "s"}`}
          {remaining != null ? ` · ${remaining} summaries left today` : ""}
        </span>
        <button
          type="button"
          className="btn primary"
          onClick={handleSummarise}
          disabled={loading}
        >
          {loading ? "Summarising…" : "Summarise"}
        </button>
      </div>

      {error && (
        <p className="error inline" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="ok inline" role="status">
          {info}
        </p>
      )}

      {loading && streamText && (
        <pre className="summary-stream" aria-live="polite">
          {streamText}
        </pre>
      )}

      {!loading && bullets.length > 0 && (
        <ul className="summary-list">
          {bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
