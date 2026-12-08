import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchBooks, friendlyError } from "../api.js";
import { ErrorBanner, LoadingStatus } from "../components/StatusMessage.jsx";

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
        <h1>Books</h1>
        <p className="lede">
          Browse the club shelf, watch each intro, and keep notes pinned to
          moments in the video.
        </p>
      </header>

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

      {loading && <LoadingStatus label="Loading books…" />}

      {!loading && error && (
        <ErrorBanner
          message={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      {!loading && !error && (
        <section className="panel" aria-live="polite">
          <h2 className="panel-title">
            {filter === "all"
              ? `All books (${books.length})`
              : `${filter === "fiction" ? "Fiction" : "Nonfiction"} (${books.length})`}
          </h2>

          {books.length === 0 ? (
            <p className="status">No books match this filter.</p>
          ) : (
            <ul className="book-list">
              {books.map((book) => (
                <li key={book.id}>
                  <Link to={`/books/${book.id}`} className="book-link">
                    <span className="book-main">
                      <span className="title">{book.title}</span>
                      <span className="author">by {book.author}</span>
                    </span>
                    <span className="tag">{book.genre}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
