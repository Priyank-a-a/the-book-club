const SPINE_COUNT = 5;

/** Stable spine colour index (0–4) for a book, so shelf and detail match. */
export function spineIndex(key) {
  let sum = 0;
  for (const ch of String(key || "")) {
    sum += ch.charCodeAt(0);
  }
  return sum % SPINE_COUNT;
}

export function spineClass(key) {
  return `spine-${spineIndex(key)}`;
}
