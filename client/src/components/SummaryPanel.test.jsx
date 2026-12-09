import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ApiError, fetchSummaryUsage, summariseBook } from "../api.js";
import SummaryPanel from "./SummaryPanel.jsx";

vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchSummaryUsage: vi.fn(),
    summariseBook: vi.fn(),
  };
});

beforeEach(() => {
  fetchSummaryUsage.mockResolvedValue({ remaining: 8, limit: 10, count: 2 });
});

describe("SummaryPanel", () => {
  it("shows remaining daily usage", async () => {
    render(<SummaryPanel bookId="b1" notesCount={2} />);
    expect(await screen.findByText("8 of 10 left today")).toBeInTheDocument();
  });

  it("still renders if usage preload fails", async () => {
    fetchSummaryUsage.mockRejectedValue(new Error("down"));
    render(<SummaryPanel bookId="b1" notesCount={2} />);
    expect(screen.getByRole("button", { name: "Summarise" })).toBeEnabled();
  });

  it("labels the button when there are no notes", async () => {
    render(<SummaryPanel bookId="b1" notesCount={0} />);
    await screen.findByText("8 of 10 left today");
    expect(
      screen.getByRole("button", { name: /summarise \(no notes yet\)/i }),
    ).toBeInTheDocument();
  });

  it("shows info message when server skips (no notes)", async () => {
    summariseBook.mockResolvedValue({
      skipped: true,
      message: "No notes to summarise for this book.",
    });
    const user = userEvent.setup();
    render(<SummaryPanel bookId="b1" notesCount={0} />);
    await user.click(screen.getByRole("button"));
    expect(await screen.findByRole("status")).toHaveTextContent(/no notes to summarise/i);
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("renders at most 5 bullets and strips bullet markers", async () => {
    summariseBook.mockImplementation(async (_id, { onChunk }) => {
      onChunk("- a", "- a");
      return {
        text: "- one\n* two\n• three\n\n- four\n- five\n- six\n- seven",
        usage: { remaining: 7, limit: 10 },
      };
    });
    const user = userEvent.setup();
    render(<SummaryPanel bookId="b1" notesCount={3} />);
    await user.click(screen.getByRole("button", { name: "Summarise" }));
    const items = await screen.findAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "one",
      "two",
      "three",
      "four",
      "five",
    ]);
    expect(screen.getByText("7 of 10 left today")).toBeInTheDocument();
  });

  it("disables the button when quota is exhausted", async () => {
    fetchSummaryUsage.mockResolvedValue({ remaining: 0, limit: 10, count: 10 });
    render(<SummaryPanel bookId="b1" notesCount={3} />);
    await screen.findByText("0 of 10 left today");
    expect(screen.getByRole("button", { name: "Summarise" })).toBeDisabled();
  });

  it("shows the 429 limit message from the server", async () => {
    summariseBook.mockRejectedValue(
      new ApiError("Daily summary limit reached (10 per day).", 429, {}),
    );
    const user = userEvent.setup();
    render(<SummaryPanel bookId="b1" notesCount={3} />);
    await user.click(screen.getByRole("button", { name: "Summarise" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/daily summary limit/i);
  });

  it("shows the server's reason when AI summaries are not configured (503)", async () => {
    summariseBook.mockRejectedValue(
      new ApiError("x", 503, {
        error: "SUMMARY_UNAVAILABLE",
        message: "AI summaries are not configured on this server (missing GROQ_API_KEY).",
      }),
    );
    const user = userEvent.setup();
    render(<SummaryPanel bookId="b1" notesCount={3} />);
    await user.click(screen.getByRole("button", { name: "Summarise" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not configured/i);
  });

  it("falls back to a generic message for 5xx without a body", async () => {
    summariseBook.mockRejectedValue(new ApiError("boom", 500, {}));
    const user = userEvent.setup();
    render(<SummaryPanel bookId="b1" notesCount={3} />);
    await user.click(screen.getByRole("button", { name: "Summarise" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/server hit a problem/i);
  });
});
