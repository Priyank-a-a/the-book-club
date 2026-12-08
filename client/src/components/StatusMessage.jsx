export function LoadingStatus({ label = "Loading…" }) {
  return (
    <p className="status loading-status" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </p>
  );
}

export function ErrorBanner({ message, onRetry, retryLabel = "Try again" }) {
  if (!message) return null;

  return (
    <div className="error" role="alert">
      <p className="error-text">{message}</p>
      {onRetry && (
        <button type="button" className="btn ghost error-retry" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}
