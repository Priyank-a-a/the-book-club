import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { ApiError, fetchBooks } from "../api.js";
import BookListPage from "./BookListPage.jsx";

vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, fetchBooks: vi.fn() };
});

const BOOKS = [
  { id: "1", title: "Dune", author: "Frank Herbert", genre: "Fiction", notesCount: 0 },
  { id: "2", title: "Sapiens", author: "Yuval Noah Harari", genre: "Nonfiction", notesCount: 1 },
  { id: "3", title: "Emma", author: "Jane Austen", genre: "Fiction", notesCount: 4 },
];

function LocationProbe() {
  const loc = useLocation();
  return <span data-testid="loc">{loc.search}</span>;
}

function renderAt(url = "/") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <BookListPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("BookListPage", () => {
  it("shows loading then the list with title, author, genre and note counts", async () => {
    fetchBooks.mockResolvedValue({ books: BOOKS });
    renderAt();
    expect(screen.getByText(/loading books/i)).toBeInTheDocument();
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("by Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("No notes yet")).toBeInTheDocument();
    expect(screen.getByText("1 club note")).toBeInTheDocument();
    expect(screen.getByText("4 club notes")).toBeInTheDocument();
    expect(screen.getByText("3 on shelf")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /dune/i })).toHaveAttribute("href", "/books/1");
  });

  it("filters by genre and syncs the URL", async () => {
    fetchBooks.mockResolvedValue({ books: BOOKS });
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Dune");

    fetchBooks.mockResolvedValue({ books: [BOOKS[1]] });
    await user.click(screen.getByRole("button", { name: "Nonfiction" }));
    await screen.findByText("1 on shelf");
    expect(fetchBooks).toHaveBeenLastCalledWith("nonfiction");
    expect(screen.getByTestId("loc")).toHaveTextContent("?genre=nonfiction");
    expect(screen.getByRole("button", { name: "Nonfiction" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fetchBooks.mockResolvedValue({ books: BOOKS });
    await user.click(screen.getByRole("button", { name: "All" }));
    await screen.findByText("3 on shelf");
    expect(screen.getByTestId("loc")).toHaveTextContent("");
  });

  it("reads the filter from the URL, case-insensitively", async () => {
    fetchBooks.mockResolvedValue({ books: [] });
    renderAt("/?genre=FICTION");
    await screen.findByText(/no books match/i);
    expect(fetchBooks).toHaveBeenCalledWith("fiction");
  });

  it("falls back to All for unknown genre values in the URL", async () => {
    fetchBooks.mockResolvedValue({ books: BOOKS });
    renderAt("/?genre=<script>alert(1)</script>");
    await screen.findByText("Dune");
    expect(fetchBooks).toHaveBeenCalledWith("all");
  });

  it("shows error banner and recovers on retry", async () => {
    fetchBooks.mockRejectedValueOnce(new ApiError("x", 0));
    fetchBooks.mockResolvedValueOnce({ books: BOOKS });
    const user = userEvent.setup();
    renderAt();
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach/i);
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(fetchBooks).toHaveBeenCalledTimes(2);
  });

  it("handles a response with no books array", async () => {
    fetchBooks.mockResolvedValue({});
    renderAt();
    await waitFor(() => expect(screen.getByText(/no books match/i)).toBeInTheDocument());
  });
});
