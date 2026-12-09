import { spineClass, spineIndex } from "./spine.js";

describe("spine helpers", () => {
  it("is stable for the same key", () => {
    expect(spineIndex("Dune")).toBe(spineIndex("Dune"));
    expect(spineClass("Dune")).toBe(`spine-${spineIndex("Dune")}`);
  });

  it("always returns an index between 0 and 4", () => {
    for (const key of ["", "a", "Sapiens", "🙂 emoji title", "x".repeat(500)]) {
      const idx = spineIndex(key);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(5);
    }
  });

  it("handles null and undefined keys", () => {
    expect(spineIndex(null)).toBe(0);
    expect(spineIndex(undefined)).toBe(0);
  });
});
