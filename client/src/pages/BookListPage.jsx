import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchBooks, friendlyError } from "../api.js";
import { ErrorBanner, LoadingStatus } from "../components/StatusMessage.jsx";
import { spineClass } from "../lib/spine.js";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "fiction", label: "Fiction" },
  { value: "nonfiction", label: "Nonfiction" },
];

function normalizeFilter(raw) {
  const value = String(raw || "all").toLowerCase();
  if (value === "fiction" || value === "nonfiction") return value;
  return "all";
}

export default function BookListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = normalizeFilter(searchParams.get("genre"));
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLoading(true);
      setError("");
      try {
        const data = await fetchBooks(filter);
        if (!cancelled) setBooks(data.books || []);
      } catch (err) {
        if (!cancelled) {
          setBooks([]);
          setError(friendlyError(err, "Could not load books."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [filter, reloadKey]);

  function setFilter(next) {
    if (next === "all") {
      setSearchParams({});
    } else {
      setSearchParams({ genre: next });
    }
  }

  return (
    <main className="page">
      <header className="header">
        <p className="brand">Book Club Notes</p>
        <h1>Club shelf</h1>
        <p className="lede">
          Pick a book, watch its intro, and pin your thoughts to the moments
          that matter.
        </p>
      </header>

      <div className="shelf-toolbar">
        <div className="filters" role="group" aria-label="Filter by genre">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={
                filter === item.value ? "filter-btn is-active" : "filter-btn"
              }
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              disabled={loading}
            >
              {item.label}
            </button>
          ))}
        </div>
        {!loading && !error && (
          <span className="count-chip">
            {books.length} on shelf
          </span>
        )}
      </div>

      {loading && <LoadingStatus label="Loading books…" />}

      {!loading && error && (
        <ErrorBanner
          message={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      {!loading && !error && (
        <section aria-live="polite" aria-label="Books">
          {books.length === 0 ? (
            <p className="status">No books match this filter.</p>
          ) : (
            <ul className="shelf">
              {books.map((book) => {
                const notesCount = book.notesCount || 0;
                return (
                  <li key={book.id}>
                    <Link to={`/books/${book.id}`} className="shelf-row">
                      <span
                        className={`spine ${spineClass(book.title)}`}
                        aria-hidden="true"
                      />
                      <span className="shelf-body">
                        <span className="shelf-head">
                          <span className="title">{book.title}</span>
                          <span className="tag">{book.genre}</span>
                        </span>
                        <span className="author">by {book.author}</span>
                        {book.description && (
                          <span className="shelf-blurb">{book.description}</span>
                        )}
                        <span className="shelf-meta">
                          {notesCount === 0
                            ? "No notes yet"
                            : `${notesCount} club note${notesCount === 1 ? "" : "s"}`}
                        </span>
                      </span>
                      <span className="shelf-arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
