import { vi } from "vitest";
import {
  resetResumeStateForTests,
  shouldResumePlayback,
  trackLocation,
} from "./resume.js";

function stubNavigationType(type) {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue(type ? [{ type }] : []);
}

afterEach(() => {
  vi.restoreAllMocks();
  resetResumeStateForTests("default");
});

describe("shouldResumePlayback", () => {
  it("resumes on the page restored by a browser refresh", () => {
    stubNavigationType("reload");
    resetResumeStateForTests("default");
    trackLocation("default");
    expect(shouldResumePlayback("default")).toBe(true);
  });

  it("resumes on refresh even when the page was first reached via an in-app link", () => {
    // A refresh keeps React Router's history key (e.g. "w8zbjc3w"), so it is not "default".
    stubNavigationType("reload");
    resetResumeStateForTests("w8zbjc3w");
    trackLocation("w8zbjc3w");
    expect(shouldResumePlayback("w8zbjc3w")).toBe(true);
  });

  it("does not resume on a fresh visit (new tab / typed URL)", () => {
    stubNavigationType("navigate");
    expect(shouldResumePlayback("default")).toBe(false);
  });

  it("does not resume when navigation timing is unavailable", () => {
    stubNavigationType(null);
    expect(shouldResumePlayback("default")).toBe(false);
  });

  it("does not resume for pages reached through in-app links after the refresh", () => {
    stubNavigationType("reload");
    trackLocation("abc123");
    expect(shouldResumePlayback("abc123")).toBe(false);
  });

  it("does not resume after in-app navigation, even via Back to the refreshed entry", () => {
    stubNavigationType("reload");
    trackLocation("default");
    trackLocation("abc123");
    trackLocation("default");
    expect(shouldResumePlayback("default")).toBe(false);
  });
});
