import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchBook, friendlyError } from "../api.js";
import NotesPanel from "../components/NotesPanel.jsx";
import { ErrorBanner, LoadingStatus } from "../components/StatusMessage.jsx";
import SummaryPanel from "../components/SummaryPanel.jsx";
import VideoPlayer from "../components/VideoPlayer.jsx";

export default function BookDetailPage() {
  const { id } = useParams();
  const videoRef = useRef(null);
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
          setBook(data.book);
          setCurrentTime(data.book?.videoPosition || 0);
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
  }, [id, reloadKey]);

  function handleNotesChange(nextNotes) {
    setBook((prev) => (prev ? { ...prev, notes: nextNotes } : prev));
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

  return (
    <main className="page">
      <p className="back">
        <Link to="/">← All books</Link>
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
          <header className="header">
            <p className="brand">Book detail</p>
            <h1 className="detail-title">{book.title}</h1>
            <p className="lede">
              by {book.author}{" "}
              <span className="tag inline-tag">{book.genre}</span>
            </p>
          </header>

          <section className="panel">
            <h2 className="panel-title">About</h2>
            <p className="description">
              {book.description || "No description yet."}
            </p>
          </section>

          <VideoPlayer
            ref={videoRef}
            bookId={book.id}
            src={book.videoUrl}
            initialPosition={book.videoPosition || 0}
            onPositionSaved={handlePositionSaved}
            onTimeUpdate={handleTimeUpdate}
          />

          <NotesPanel
            bookId={book.id}
            notes={book.notes}
            onNotesChange={handleNotesChange}
            currentTime={currentTime}
            onSeekToPin={handleSeekToPin}
          />

          <SummaryPanel
            bookId={book.id}
            notesCount={book.notes?.length || 0}
          />
        </>
      )}
    </main>
  );
}
