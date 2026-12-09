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
      const aiUnavailable =
        (err?.status === 502 || err?.status === 503) && err.body?.message;
      setError(
        aiUnavailable
          ? err.body.message
          : friendlyError(err, "Could not summarise notes."),
      );
    } finally {
      setLoading(false);
    }
  }

  const remaining =
    usage && Number.isFinite(usage.remaining) ? usage.remaining : null;
  const limit = usage?.limit ?? 10;
  const outOfQuota = remaining === 0;
  const visibleBullets = loading ? bulletsFromText(streamText) : bullets;

  return (
    <section className="panel summary-panel">
      <div className="panel-head">
        <h2 className="panel-title">AI summary</h2>
        {remaining != null && (
          <span className={outOfQuota ? "count-chip is-warn" : "count-chip"}>
            {remaining} of {limit} left today
          </span>
        )}
      </div>

      <div className="summary-intro">
        <p className="status">
          Turn this book&apos;s notes into up to 5 bullet points. The summary
          uses your notes only.
        </p>
        <button
          type="button"
          className="btn primary"
          onClick={handleSummarise}
          disabled={loading || outOfQuota}
        >
          {loading
            ? "Summarising…"
            : notesCount === 0
              ? "Summarise (no notes yet)"
              : "Summarise"}
        </button>
      </div>

      {loading && (
        <div className="stream-bar" aria-hidden="true">
          <span />
        </div>
      )}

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

      {visibleBullets.length > 0 && (
        <ul className="summary-list" aria-live="polite">
          {visibleBullets.map((item, i) => (
            <li key={`${i}-${item}`} className="summary-item">
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
