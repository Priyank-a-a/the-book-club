import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { fetchBook, friendlyError } from "../api.js";
import NotesPanel from "../components/NotesPanel.jsx";
import { ErrorBanner, LoadingStatus } from "../components/StatusMessage.jsx";
import SummaryPanel from "../components/SummaryPanel.jsx";
import VideoPlayer from "../components/VideoPlayer.jsx";
import { shouldResumePlayback } from "../lib/resume.js";
import { spineClass } from "../lib/spine.js";

export default function BookDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const videoRef = useRef(null);
  const [startPosition, setStartPosition] = useState(0);
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      setBook(null);
      setCurrentTime(0);
      try {
        const data = await fetchBook(id);
        if (!cancelled) {
          const start = shouldResumePlayback(location.key)
            ? data.book?.videoPosition || 0
            : 0;
          setBook(data.book);
          setStartPosition(start);
          setCurrentTime(start);
        }
      } catch (err) {
        if (!cancelled) {
          setError(friendlyError(err, "Could not load book."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // location.key is read once per load; changing it alone must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

  function handleNotesChange(next) {
    setBook((prev) => {
      if (!prev) return prev;
      const notes = typeof next === "function" ? next(prev.notes || []) : next;
      return { ...prev, notes };
    });
  }

  function handlePositionSaved(videoPosition) {
    setBook((prev) => (prev ? { ...prev, videoPosition } : prev));
  }

  function handleSeekToPin(seconds) {
    videoRef.current?.seekTo(seconds);
    setCurrentTime(seconds);
  }

  function handleTimeUpdate(seconds) {
    setCurrentTime((prev) =>
      Math.abs(prev - seconds) >= 0.25 ? seconds : prev,
    );
  }

  const notesCount = book?.notes?.length || 0;
  const pins = (book?.notes || [])
    .filter((n) => n.pinTime != null)
    .map((n) => ({ id: n.id, time: n.pinTime, text: n.text }));

  return (
    <main className="page page-wide">
      <p className="back">
        <Link to="/">← Club shelf</Link>
      </p>

      {loading && <LoadingStatus label="Loading book…" />}

      {!loading && error && (
        <section className="panel" role="alert">
          <h1 className="detail-title">Book not found</h1>
          <ErrorBanner
            message={error}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
          <p className="lede">
            That book ID may be unknown, or the API may be unreachable. You can
            retry or go back to the list.
          </p>
        </section>
      )}

      {!loading && !error && book && (
        <>
          <header className="book-hero">
            <div
              className={`book-cover ${spineClass(book.title)}`}
              aria-hidden="true"
            >
              <span className="book-cover-title">{book.title}</span>
              <span className="book-cover-author">{book.author}</span>
            </div>
            <div className="book-hero-text">
              <p className="brand">{book.genre}</p>
              <h1 className="detail-title">{book.title}</h1>
              <p className="author-line">by {book.author}</p>
              <p className="description">
                {book.description || "No description yet."}
              </p>
              <p className="hero-meta">
                {notesCount === 0
                  ? "No club notes yet"
                  : `${notesCount} club note${notesCount === 1 ? "" : "s"}`}
                {pins.length > 0 && ` · ${pins.length} pinned to the intro`}
              </p>
            </div>
          </header>

          <div className="studio">
            <div className="studio-main">
              <VideoPlayer
                ref={videoRef}
                bookId={book.id}
                src={book.videoUrl}
                initialPosition={startPosition}
                onPositionSaved={handlePositionSaved}
                onTimeUpdate={handleTimeUpdate}
                pins={pins}
              />
            </div>
            <div className="studio-side">
              <NotesPanel
                bookId={book.id}
                notes={book.notes}
                onNotesChange={handleNotesChange}
                currentTime={currentTime}
                onSeekToPin={handleSeekToPin}
              />
            </div>
          </div>

          <SummaryPanel bookId={book.id} notesCount={notesCount} />
        </>
      )}
    </main>
  );
}
