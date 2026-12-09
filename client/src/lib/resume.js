let navigatedInApp = false;

/**
 * Key of the history entry the browser loaded. React Router stores it in
 * history.state, and a refresh keeps it, so it is "default" only for entries
 * that were never navigated to inside the app.
 */
function readInitialKey() {
  if (typeof window === "undefined") return "default";
  return window.history.state?.key ?? "default";
}

let initialKey = readInitialKey();

function navigationType() {
  if (typeof performance === "undefined" || !performance.getEntriesByType) {
    return "navigate";
  }
  return performance.getEntriesByType("navigation")[0]?.type || "navigate";
}

/** Call whenever the router location changes. */
export function trackLocation(locationKey) {
  if (locationKey !== initialKey) navigatedInApp = true;
}

/**
 * Resume saved playback only for the page restored by a browser refresh.
 * In-app navigation (including Back), new tabs and typed URLs start at 0:00.
 */
export function shouldResumePlayback(locationKey) {
  return (
    navigationType() === "reload" &&
    !navigatedInApp &&
    locationKey === initialKey
  );
}

export function resetResumeStateForTests(key = readInitialKey()) {
  navigatedInApp = false;
  initialKey = key;
}
