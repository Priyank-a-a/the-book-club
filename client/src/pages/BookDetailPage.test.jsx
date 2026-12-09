import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import {
  ApiError,
  fetchBook,
  fetchBooks,
  fetchSummaryUsage,
  saveVideoPosition,
} from "../api.js";
import Layout from "../components/Layout.jsx";
import { resetResumeStateForTests } from "../lib/resume.js";
import BookDetailPage from "./BookDetailPage.jsx";
import BookListPage from "./BookListPage.jsx";

vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchBook: vi.fn(),
    fetchBooks: vi.fn(),
    fetchSummaryUsage: vi.fn(),
    saveVideoPosition: vi.fn(),
  };
});

const BOOK = {
  id: "b1",
  title: "Dune",
  author: "Frank Herbert",
  genre: "Fiction",
  description: "Desert planet.",
  videoUrl: "/videos/intro.mp4",
  videoPosition: 0,
  notes: [
    { id: "n1", text: "Spice must flow", pinTime: 4 },
    { id: "n2", text: "Unpinned idea", pinTime: null },
  ],
};

function renderAt(id = "b1") {
  return render(
    <MemoryRouter initialEntries={[`/books/${id}`]}>
      <Routes>
        <Route path="/books/:id" element={<BookDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchSummaryUsage.mockResolvedValue({ remaining: 10, limit: 10 });
  saveVideoPosition.mockResolvedValue({ videoPosition: 0 });
});

let navSpy;

afterEach(() => {
  navSpy?.mockRestore();
  navSpy = undefined;
  resetResumeStateForTests();
});

describe("BookDetailPage", () => {
  it("renders book details, video, notes and summary panels", async () => {
    fetchBook.mockResolvedValue({ book: BOOK });
    renderAt();
    expect(screen.getByText(/loading book/i)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("by Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("Desert planet.")).toBeInTheDocument();
    expect(screen.getByText(/2 club notes · 1 pinned to the intro/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /play video/i })).toBeInTheDocument();
    expect(screen.getByText("Spice must flow")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /ai summary/i })).toBeInTheDocument();
    expect(fetchBook).toHaveBeenCalledWith("b1");
  });

  it("shows a fallback when description is missing", async () => {
    fetchBook.mockResolvedValue({ book: { ...BOOK, description: "", notes: [] } });
    renderAt();
    expect(await screen.findByText("No description yet.")).toBeInTheDocument();
    expect(screen.getByText("No club notes yet")).toBeInTheDocument();
  });

  it("shows Book not found with the API message for an unknown id", async () => {
    fetchBook.mockRejectedValue(
      new ApiError("x", 404, { error: "Unknown book ID", message: "No book exists with that ID." }),
    );
    renderAt("does-not-exist");
    expect(await screen.findByRole("heading", { name: /book not found/i })).toBeInTheDocument();
    expect(screen.getByText(/no book exists with that id/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /club shelf/i })).toHaveAttribute("href", "/");
  });

  it("retries loading after a failure", async () => {
    fetchBook.mockRejectedValueOnce(new ApiError("x", 500));
    fetchBook.mockResolvedValueOnce({ book: BOOK });
    const user = userEvent.setup();
    renderAt();
    await screen.findByRole("heading", { name: /book not found/i });
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
  });

  it("resumes the saved position after a browser refresh", async () => {
    navSpy = vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: "reload" }]);
    fetchBook.mockResolvedValue({ book: { ...BOOK, videoPosition: 5 } });
    renderAt();
    expect(await screen.findByText(/will resume near 0:05/i)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /pin to video at 0:05/i })).toBeInTheDocument();
  });

  it("starts at 0:00 when arriving on a fresh visit", async () => {
    navSpy = vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: "navigate" }]);
    fetchBook.mockResolvedValue({ book: { ...BOOK, videoPosition: 5 } });
    renderAt();
    await screen.findByRole("heading", { name: "Dune" });
    expect(screen.queryByText(/will resume near/i)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /pin to video at 0:00/i })).toBeInTheDocument();
  });

  it("starts at 0:00 when coming back from the shelf after a refresh", async () => {
    navSpy = vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type: "reload" }]);
    fetchBook.mockResolvedValue({ book: { ...BOOK, videoPosition: 5 } });
    fetchBooks.mockResolvedValue({ books: [{ ...BOOK, notesCount: 2 }] });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/books/b1"]}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<BookListPage />} />
            <Route path="books/:id" element={<BookDetailPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/will resume near 0:05/i)).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /club shelf/i }));
    await user.click(await screen.findByRole("link", { name: /dune/i }));
    await screen.findByRole("heading", { name: "Dune" });
    expect(screen.queryByText(/will resume near/i)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /pin to video at 0:00/i })).toBeInTheDocument();
  });

  it("jump-to-pin from the notes list seeks the video", async () => {
    fetchBook.mockResolvedValue({ book: BOOK });
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Spice must flow");
    await user.click(screen.getByRole("button", { name: "0:04" }));
    expect(document.querySelector("video").currentTime).toBe(4);
  });
});
