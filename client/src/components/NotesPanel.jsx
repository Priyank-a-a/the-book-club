import { useState } from "react";
import { createNote, deleteNote, friendlyError, updateNote } from "../api.js";

const MAX_LENGTH = 2000;

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function validateDraft(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return "Note text cannot be empty.";
  }
  if (trimmed.length > MAX_LENGTH) {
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
  const [editPinToVideo, setEditPinToVideo] = useState(true);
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
      onNotesChange([...(notes || []), note]);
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
    setEditPinToVideo(note.pinTime != null);
    setEditError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft("");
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
      const pinTime = resolvePinTime(editPinToVideo, currentTime);
      const { note } = await updateNote(bookId, editingId, {
        text: editDraft,
        pinTime,
      });
      onNotesChange((notes || []).map((n) => (n.id === note.id ? note : n)));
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
      onNotesChange((notes || []).filter((n) => n.id !== noteId));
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

  return (
    <section className="panel">
      <h2 className="panel-title">Notes</h2>
      <p className="status video-caption">
        Pin a note to the current video time. Click a pinned note (or Jump) to
        seek the video to that moment.
      </p>

      <form className="note-form" onSubmit={handleCreate}>
        <label className="field-label" htmlFor="new-note">
          Add a note
        </label>
        <textarea
          id="new-note"
          className="note-input"
          rows={4}
          value={draft}
          maxLength={MAX_LENGTH + 50}
          placeholder="Write something about this moment…"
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
            Pin to current video time{" "}
            <span className="pin-live">({liveLabel})</span>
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
            {draft.trim().length}/{MAX_LENGTH}
          </span>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? "Saving…" : pinToVideo ? "Save & pin" : "Save note"}
          </button>
        </div>
      </form>

      {!notes?.length ? (
        <p className="status">No notes yet.</p>
      ) : (
        <ul className="notes-list">
          {notes.map((note) => {
            const pinned = note.pinTime != null;
            return (
              <li key={note.id} className="note-item">
                {editingId === note.id ? (
                  <form className="note-form compact" onSubmit={handleUpdate}>
                    <textarea
                      className="note-input"
                      rows={3}
                      value={editDraft}
                      maxLength={MAX_LENGTH + 50}
                      onChange={(e) => {
                        setEditDraft(e.target.value);
                        if (editError) setEditError("");
                      }}
                      disabled={editSaving}
                      aria-label="Edit note"
                    />
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={editPinToVideo}
                        onChange={(e) => setEditPinToVideo(e.target.checked)}
                        disabled={editSaving}
                      />
                      <span>
                        Pin to current video time{" "}
                        <span className="pin-live">({liveLabel})</span>
                      </span>
                    </label>
                    {editError && (
                      <p className="error inline" role="alert">
                        {editError}
                      </p>
                    )}
                    <div className="form-row">
                      <span className="char-count">
                        {editDraft.trim().length}/{MAX_LENGTH}
                      </span>
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn ghost"
                          onClick={cancelEdit}
                          disabled={editSaving}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn primary"
                          disabled={editSaving}
                        >
                          {editSaving ? "Saving…" : "Update"}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className={pinned ? "note-body is-pinned" : "note-body"}
                      onClick={() => handleJump(note)}
                      disabled={!pinned}
                      title={
                        pinned
                          ? `Jump video to ${formatTime(note.pinTime)}`
                          : "Not pinned to video"
                      }
                    >
                      <span className="note-text">{note.text}</span>
                      {pinned ? (
                        <span className="pin-badge">
                          Pinned at {formatTime(note.pinTime)}
                        </span>
                      ) : (
                        <span className="pin-badge is-muted">Not pinned</span>
                      )}
                    </button>
                    <div className="btn-row">
                      {pinned && (
                        <button
                          type="button"
                          className="btn primary"
                          onClick={() => handleJump(note)}
                        >
                          Jump to pin
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => startEdit(note)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn danger"
                        onClick={() => handleDelete(note.id)}
                        disabled={deletingId === note.id}
                      >
                        {deletingId === note.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
