import { useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ApiError, createNote, deleteNote, updateNote } from "../api.js";
import NotesPanel from "./NotesPanel.jsx";

vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
  };
});

const pinnedNote = {
  id: "n1",
  text: "Pinned thought",
  pinTime: 65,
};
const loosNote = { id: "n2", text: "Loose thought", pinTime: null };

/** Owns the notes state like BookDetailPage does, so updater callbacks are exercised. */
function Host({ initialNotes, onNotesChange, ...rest }) {
  const [notes, setNotes] = useState(initialNotes);
  return (
    <NotesPanel
      notes={notes}
      onNotesChange={(next) => {
        onNotesChange(next);
        setNotes(next);
      }}
      {...rest}
    />
  );
}

function renderPanel({ notes = [], ...props } = {}) {
  const onNotesChange = vi.fn();
  const onSeekToPin = vi.fn();
  const utils = render(
    <Host
      bookId="b1"
      initialNotes={notes}
      onNotesChange={onNotesChange}
      onSeekToPin={onSeekToPin}
      currentTime={0}
      {...props}
    />,
  );
  return { ...utils, onNotesChange, onSeekToPin };
}

function noteTexts() {
  return [...document.querySelectorAll(".note-text")].map((p) => p.textContent);
}

describe("NotesPanel — create", () => {
  it("shows empty state and count 0", () => {
    renderPanel();
    expect(screen.getByText(/no notes yet/i)).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("blocks whitespace-only notes without calling the API", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.type(screen.getByLabelText(/add a note/i), "    ");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot be empty/i);
    expect(createNote).not.toHaveBeenCalled();
  });

  it("blocks notes over 2000 characters", async () => {
    const user = userEvent.setup();
    renderPanel();
    const box = screen.getByLabelText(/add a note/i);
    await user.click(box);
    await user.paste("a".repeat(2001));
    expect(screen.getByText("2001/2000")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/2000/);
    expect(createNote).not.toHaveBeenCalled();
  });

  it("blocks zero-width-only notes", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByLabelText(/add a note/i));
    await user.paste("\u200b\u200b\ufeff");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot be empty/i);
    expect(createNote).not.toHaveBeenCalled();
  });

  it("counts emoji as one character and allows 2000 of them", async () => {
    createNote.mockResolvedValue({ note: { id: "e", text: "😀", pinTime: 0 } });
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByLabelText(/add a note/i));
    await user.paste("😀".repeat(2000));
    expect(screen.getByText("2000/2000")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(createNote).toHaveBeenCalledTimes(1);
  });

  it("accepts exactly 2000 characters", async () => {
    createNote.mockResolvedValue({ note: { id: "x", text: "a".repeat(2000), pinTime: null } });
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByLabelText(/add a note/i));
    await user.paste("a".repeat(2000));
    await user.click(screen.getByRole("button", { name: /save note/i }));
    expect(createNote).toHaveBeenCalledTimes(1);
  });

  it("pins new note to current video time (rounded to 2dp)", async () => {
    createNote.mockResolvedValue({ note: { id: "n9", text: "Hi", pinTime: 12.35 } });
    const user = userEvent.setup();
    renderPanel({ currentTime: 12.3456 });
    expect(screen.getByText("0:12")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/add a note/i), "Hi");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));

    expect(createNote).toHaveBeenCalledWith("b1", { text: "Hi", pinTime: 12.35 });
    await screen.findByText(/note saved and pinned at 0:12/i);
    expect(noteTexts()).toEqual(["Hi"]);
    expect(screen.getByLabelText(/add a note/i)).toHaveValue("");
  });

  it("sends pinTime null when pin checkbox is unchecked", async () => {
    createNote.mockResolvedValue({ note: { id: "n9", text: "Hi", pinTime: null } });
    const user = userEvent.setup();
    renderPanel({ currentTime: 30 });
    await user.click(screen.getByRole("checkbox"));
    await user.type(screen.getByLabelText(/add a note/i), "Hi");
    await user.click(screen.getByRole("button", { name: /save note/i }));
    expect(createNote).toHaveBeenCalledWith("b1", { text: "Hi", pinTime: null });
    await screen.findByText(/^note saved\.$/i);
  });

  it("falls back to pinTime 0 for invalid current time", async () => {
    createNote.mockResolvedValue({ note: { id: "n9", text: "Hi", pinTime: 0 } });
    const user = userEvent.setup();
    renderPanel({ currentTime: Number.NaN });
    await user.type(screen.getByLabelText(/add a note/i), "Hi");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(createNote).toHaveBeenCalledWith("b1", { text: "Hi", pinTime: 0 });
  });

  it("keeps draft and shows server error message when save fails", async () => {
    createNote.mockRejectedValue(
      new ApiError("x", 404, { error: "Unknown book ID", message: "No book exists with that ID." }),
    );
    const user = userEvent.setup();
    const { onNotesChange } = renderPanel();
    await user.type(screen.getByLabelText(/add a note/i), "Keep me");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no book exists/i);
    expect(screen.getByLabelText(/add a note/i)).toHaveValue("Keep me");
    expect(onNotesChange).not.toHaveBeenCalled();
  });

  it("treats a response without a note id as a failure", async () => {
    createNote.mockResolvedValue({});
    const user = userEvent.setup();
    renderPanel();
    await user.type(screen.getByLabelText(/add a note/i), "Hi");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no note/i);
  });

  it("disables the form while saving to prevent double submit", async () => {
    let resolve;
    createNote.mockReturnValue(new Promise((r) => (resolve = r)));
    const user = userEvent.setup();
    renderPanel();
    await user.type(screen.getByLabelText(/add a note/i), "Once");
    await user.click(screen.getByRole("button", { name: /save & pin/i }));
    const saving = screen.getByRole("button", { name: /saving/i });
    expect(saving).toBeDisabled();
    await user.click(saving);
    expect(createNote).toHaveBeenCalledTimes(1);
    resolve({ note: { id: "n", text: "Once", pinTime: 0 } });
    await screen.findByText(/note saved/i);
  });

  it("renders note text as plain text (no HTML injection)", () => {
    renderPanel({
      notes: [{ id: "x", text: "<img src=x onerror=alert(1)>", pinTime: null }],
    });
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("NotesPanel — edit", () => {
  it("edits text only and never sends pinTime (pin preserved)", async () => {
    updateNote.mockResolvedValue({ note: { ...pinnedNote, text: "Changed" } });
    const user = userEvent.setup();
    renderPanel({
      notes: [pinnedNote, loosNote],
      currentTime: 300,
    });

    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    expect(screen.getByText(/pin stays at 1:05/i)).toBeInTheDocument();
    const box = screen.getByLabelText(/edit note/i);
    await user.clear(box);
    await user.type(box, "Changed");
    await user.click(screen.getByRole("button", { name: "Update" }));

    expect(updateNote).toHaveBeenCalledWith("b1", "n1", { text: "Changed" });
    expect(updateNote.mock.calls[0][2]).not.toHaveProperty("pinTime");
    await waitFor(() => expect(noteTexts()).toEqual(["Changed", "Loose thought"]));
    expect(screen.getByRole("button", { name: "1:05" })).toBeInTheDocument();
  });

  it("says unpinned notes stay unpinned when editing", async () => {
    const user = userEvent.setup();
    renderPanel({ notes: [loosNote] });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByText(/not pinned/i)).toBeInTheDocument();
  });

  it("rejects empty edit", async () => {
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote] });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByLabelText(/edit note/i));
    await user.click(screen.getByRole("button", { name: "Update" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot be empty/i);
    expect(updateNote).not.toHaveBeenCalled();
  });

  it("cancel restores view without calling the API", async () => {
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote] });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Pinned thought")).toBeInTheDocument();
    expect(updateNote).not.toHaveBeenCalled();
  });

  it("shows error and keeps editor open when update fails", async () => {
    updateNote.mockRejectedValue(new ApiError("x", 500));
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote] });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "Update" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/server hit a problem/i);
    expect(screen.getByLabelText(/edit note/i)).toBeInTheDocument();
  });
});

describe("NotesPanel — delete & jump", () => {
  it("deletes a note and removes it from the list", async () => {
    deleteNote.mockResolvedValue(null);
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote, loosNote] });
    await user.click(screen.getAllByRole("button", { name: "Delete" })[1]);
    await waitFor(() => expect(noteTexts()).toEqual(["Pinned thought"]));
    expect(deleteNote).toHaveBeenCalledWith("b1", "n2");
  });

  it("two quick deletes both stick (no ghost note reappears)", async () => {
    const resolvers = [];
    deleteNote.mockImplementation(() => new Promise((r) => resolvers.push(r)));
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote, loosNote, { id: "n3", text: "Third", pinTime: null }] });
    const buttons = screen.getAllByRole("button", { name: "Delete" });
    await user.click(buttons[0]);
    await user.click(buttons[1]);
    await act(async () => resolvers[0](null));
    await act(async () => resolvers[1](null));
    expect(noteTexts()).toEqual(["Third"]);
  });

  it("an edit finishing after another note's delete does not resurrect it", async () => {
    let resolveUpdate;
    updateNote.mockImplementation(() => new Promise((r) => (resolveUpdate = r)));
    deleteNote.mockResolvedValue(null);
    const user = userEvent.setup();
    renderPanel({ notes: [pinnedNote, loosNote] });
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    await user.click(screen.getByRole("button", { name: "Update" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteNote).toHaveBeenCalledWith("b1", "n2"));
    await act(async () => resolveUpdate({ note: { ...pinnedNote, text: "Edited" } }));
    expect(noteTexts()).toEqual(["Edited"]);
  });

  it("shows error when delete fails and keeps the note", async () => {
    deleteNote.mockRejectedValue(new ApiError("x", 404, { message: "No note exists" }));
    const user = userEvent.setup();
    const { onNotesChange } = renderPanel({ notes: [pinnedNote] });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no note exists/i);
    expect(onNotesChange).not.toHaveBeenCalled();
  });

  it("jump chip seeks to the pin time", async () => {
    const user = userEvent.setup();
    const { onSeekToPin } = renderPanel({ notes: [pinnedNote] });
    await user.click(screen.getByRole("button", { name: "1:05" }));
    expect(onSeekToPin).toHaveBeenCalledWith(65);
  });

  it("unpinned notes show a non-clickable Unpinned label", () => {
    renderPanel({ notes: [loosNote] });
    expect(screen.getByText("Unpinned").tagName).toBe("SPAN");
  });

  it("highlights the note whose pin is within 3s of current time", () => {
    const { container } = renderPanel({ notes: [pinnedNote], currentTime: 66 });
    expect(container.querySelector(".note-item.is-current")).not.toBeNull();
  });
});
