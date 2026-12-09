import { useEffect, useId, useRef, useState } from "react";

export const DEMO_USER = {
  name: "Demo reader",
  role: "Book club member",
  access: "No sign-in required",
  storage: "Notes and playback position are shared across this demo.",
};

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </svg>
  );
}

export default function UserMenu({ user = DEMO_USER }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={open ? "user-btn is-open" : "user-btn"}
        aria-label="Open profile"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <UserIcon />
      </button>

      {open && (
        <div
          id={panelId}
          className="user-card"
          role="dialog"
          aria-label="Profile details"
        >
          <div className="user-card-head">
            <span className="user-avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <p className="user-name">{user.name}</p>
              <p className="user-role">{user.role}</p>
            </div>
          </div>
          <dl className="user-details">
            <div>
              <dt>Access</dt>
              <dd>{user.access}</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>{user.storage}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
