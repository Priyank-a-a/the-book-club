import { useState } from "react";
import { createNote, deleteNote, friendlyError, updateNote } from "../api.js";

const MAX_LENGTH = 2000;
const INVISIBLE_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g;

/** Matches the server: count code points so an emoji is one character. */
function charCount(text) {
  return [...text.trim()].length;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function validateDraft(text) {
  if (!text.replace(INVISIBLE_CHARS, "").trim()) {
    return "Note text cannot be empty.";
  }
  if (charCount(text) > MAX_LENGTH) {
    return `Note text cannot exceed ${MAX_LENGTH} characters.`;
  }
  return "";
}

function resolvePinTime(shouldPin, currentTime) {
  if (!shouldPin) return null;
  if (!Number.isFinite(currentTime) || currentTime < 0) return 0;
  return Number(currentTime.toFixed(2));
}

export default function NotesPanel({
  bookId,
  notes,
  onNotesChange,
  currentTime = 0,
  onSeekToPin,
}) {
  const [draft, setDraft] = useState("");
  const [pinToVideo, setPinToVideo] = useState(true);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [editPinTime, setEditPinTime] = useState(null);
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  async function handleCreate(event) {
    event.preventDefault();
    setFormSuccess("");

    const localError = validateDraft(draft);
    if (localError) {
      setFormError(localError);
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      const pinTime = resolvePinTime(pinToVideo, currentTime);
      const { note } = await createNote(bookId, { text: draft, pinTime });
      if (!note?.id) {
        throw new Error("Save succeeded but the server returned no note.");
      }
      // Updater form: other requests may have changed the list meanwhile.
      onNotesChange((prev) => [...(prev || []), note]);
      setDraft("");
      setFormSuccess(
        note.pinTime != null
          ? `Note saved and pinned at ${formatTime(note.pinTime)}.`
          : "Note saved.",
      );
    } catch (err) {
      setFormError(friendlyError(err, "Could not save note."));
      setFormSuccess("");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(note) {
    setEditingId(note.id);
    setEditDraft(note.text);
    // Preserve existing pin; editing text must not change pinTime.
    setEditPinTime(note.pinTime ?? null);
    setEditError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft("");
    setEditPinTime(null);
    setEditError("");
  }

  async function handleUpdate(event) {
    event.preventDefault();
    if (!editingId) return;

    const localError = validateDraft(editDraft);
    if (localError) {
      setEditError(localError);
      return;
    }

    setEditError("");
    setEditSaving(true);
    try {
      // Send text only — omit pinTime so the server leaves it unchanged.
      const { note } = await updateNote(bookId, editingId, {
        text: editDraft,
      });
      onNotesChange((prev) =>
        (prev || []).map((n) => (n.id === note.id ? note : n)),
      );
      cancelEdit();
    } catch (err) {
      setEditError(friendlyError(err, "Could not update note."));
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(noteId) {
    setFormError("");
    setFormSuccess("");
    setDeletingId(noteId);
    try {
      await deleteNote(bookId, noteId);
      onNotesChange((prev) => (prev || []).filter((n) => n.id !== noteId));
      if (editingId === noteId) cancelEdit();
    } catch (err) {
      setFormError(friendlyError(err, "Could not delete note."));
    } finally {
      setDeletingId("");
    }
  }

  function handleJump(note) {
    if (note.pinTime == null || !onSeekToPin) return;
    onSeekToPin(note.pinTime);
  }

  const liveLabel = formatTime(currentTime);

  function isCurrent(note) {
    return (
      note.pinTime != null &&
      currentTime >= note.pinTime &&
      currentTime - note.pinTime < 3
    );
  }

  return (
    <section className="panel notes-panel">
      <div className="panel-head">
        <h2 className="panel-title">Notes</h2>
        <span className="count-chip">{notes?.length || 0}</span>
      </div>

      {!notes?.length ? (
        <p className="status notes-empty">
          No notes yet. Play the intro and capture your first thought below.
        </p>
      ) : (
        <ul className="notes-list">
          {notes.map((note) => {
            const pinned = note.pinTime != null;
            const itemClass = isCurrent(note)
              ? "note-item is-current"
              : "note-item";
            return (
              <li key={note.id} className={itemClass}>
                {editingId === note.id ? (
                  <form className="note-form compact" onSubmit={handleUpdate}>
                    <textarea
                      className="note-input"
                      rows={3}
                      value={editDraft}
                      maxLength={MAX_LENGTH * 2 + 50}
                      onChange={(e) => {
                        setEditDraft(e.target.value);
                        if (editError) setEditError("");
                      }}
                      disabled={editSaving}
                      aria-label="Edit note"
                    />
                    <p className="status pin-readonly">
                      {editPinTime != null
                        ? `Pin stays at ${formatTime(editPinTime)} (not changed by edit).`
                        : "This note is not pinned (edit does not add a pin)."}
                    </p>
                    {editError && (
                      <p className="error inline" role="alert">
                        {editError}
                      </p>
                    )}
                    <div className="form-row">
                      <span className="char-count">
                        {charCount(editDraft)}/{MAX_LENGTH}
                      </span>
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={cancelEdit}
                          disabled={editSaving}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn primary small"
                          disabled={editSaving}
                        >
                          {editSaving ? "Saving…" : "Update"}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="note-head">
                      {pinned ? (
                        <button
                          type="button"
                          className="time-chip"
                          onClick={() => handleJump(note)}
                          title={`Jump video to ${formatTime(note.pinTime)}`}
                        >
                          {formatTime(note.pinTime)}
                        </button>
                      ) : (
                        <span className="time-chip is-muted">Unpinned</span>
                      )}
                      <div className="note-actions">
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => startEdit(note)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="link-btn danger"
                          onClick={() => handleDelete(note.id)}
                          disabled={deletingId === note.id}
                        >
                          {deletingId === note.id ? "Deleting…" : "Delete"}
                        </button>
                      </div>
                    </div>
                    <p className="note-text">{note.text}</p>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form className="note-form composer" onSubmit={handleCreate}>
        <label className="field-label" htmlFor="new-note">
          Add a note
        </label>
        <textarea
          id="new-note"
          className="note-input"
          rows={3}
          value={draft}
          maxLength={MAX_LENGTH * 2 + 50}
          placeholder="Capture a thought about this moment…"
          onChange={(e) => {
            setDraft(e.target.value);
            if (formError) setFormError("");
            if (formSuccess) setFormSuccess("");
          }}
          disabled={saving}
        />
        <label className="check-row">
          <input
            type="checkbox"
            checked={pinToVideo}
            onChange={(e) => setPinToVideo(e.target.checked)}
            disabled={saving}
          />
          <span>
            Pin to video at <span className="pin-live">{liveLabel}</span>
          </span>
        </label>
        {formError && (
          <p className="error inline" role="alert">
            {formError}
          </p>
        )}
        {formSuccess && (
          <p className="ok inline" role="status">
            {formSuccess}
          </p>
        )}
        <div className="form-row">
          <span className="char-count">
            {charCount(draft)}/{MAX_LENGTH}
          </span>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? "Saving…" : pinToVideo ? "Save & pin" : "Save note"}
          </button>
        </div>
      </form>
    </section>
  );
}
