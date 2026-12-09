import { act, createRef } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ApiError, saveVideoPosition } from "../api.js";
import VideoPlayer from "./VideoPlayer.jsx";

vi.mock("../api.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, saveVideoPosition: vi.fn() };
});

function setDuration(video, seconds) {
  Object.defineProperty(video, "duration", { configurable: true, value: seconds });
}

function loadMetadata(video, duration = 60) {
  setDuration(video, duration);
  fireEvent(video, new Event("loadedmetadata"));
}

function renderPlayer(props = {}) {
  const ref = createRef();
  const utils = render(
    <VideoPlayer ref={ref} bookId="b1" src="/videos/intro.mp4" {...props} />,
  );
  const video = utils.container.querySelector("video");
  return { ...utils, ref, video };
}

beforeEach(() => {
  saveVideoPosition.mockImplementation(async (_id, position) => ({
    videoPosition: position,
  }));
});

describe("VideoPlayer", () => {
  it("renders explicit Play control and time readout", () => {
    renderPlayer();
    expect(screen.getByRole("button", { name: /play video/i })).toBeInTheDocument();
    expect(screen.getByText("0:00 / 0:00")).toBeInTheDocument();
    expect(screen.getByLabelText(/seek video position/i)).toBeInTheDocument();
  });

  it("toggles Play / Pause", async () => {
    const user = userEvent.setup();
    renderPlayer();
    await user.click(screen.getByRole("button", { name: /play video/i }));
    expect(screen.getByRole("button", { name: /pause video/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /pause video/i }));
    expect(screen.getByRole("button", { name: /play video/i })).toBeInTheDocument();
  });

  it("resumes from the saved position after metadata loads", () => {
    const { video } = renderPlayer({ initialPosition: 42 });
    expect(screen.getByText(/will resume near 0:42/i)).toBeInTheDocument();
    loadMetadata(video, 120);
    expect(video.currentTime).toBe(42);
  });

  it("clamps resume position to just before the end of the video", () => {
    const { video } = renderPlayer({ initialPosition: 999 });
    loadMetadata(video, 10);
    expect(video.currentTime).toBeCloseTo(9.75, 2);
  });

  it("saves position on pause", async () => {
    const onPositionSaved = vi.fn();
    const { video } = renderPlayer({ onPositionSaved });
    loadMetadata(video);
    video.currentTime = 17.456;
    fireEvent(video, new Event("pause"));
    await waitFor(() => expect(saveVideoPosition).toHaveBeenCalledWith("b1", 17.46));
    await waitFor(() => expect(onPositionSaved).toHaveBeenCalledWith(17.46));
    expect(await screen.findByText(/saved at 0:17/i)).toBeInTheDocument();
  });

  it("skips duplicate saves within 0.5s of the last saved position", async () => {
    const { video } = renderPlayer();
    loadMetadata(video);
    video.currentTime = 10;
    fireEvent(video, new Event("pause"));
    await waitFor(() => expect(saveVideoPosition).toHaveBeenCalledTimes(1));
    video.currentTime = 10.2;
    fireEvent(video, new Event("pause"));
    await new Promise((r) => setTimeout(r, 20));
    expect(saveVideoPosition).toHaveBeenCalledTimes(1);
  });

  it("shows a friendly error when saving position fails", async () => {
    saveVideoPosition.mockRejectedValue(new ApiError("x", 0));
    const { video } = renderPlayer();
    loadMetadata(video);
    video.currentTime = 5;
    fireEvent(video, new Event("pause"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach/i);
  });

  it("forces a final save on unmount", async () => {
    const { video, unmount } = renderPlayer();
    loadMetadata(video);
    video.currentTime = 3;
    unmount();
    await waitFor(() => expect(saveVideoPosition).toHaveBeenCalledWith("b1", 3));
  });

  it("does not overwrite the saved position when unmounted before the video loaded", async () => {
    const { unmount } = renderPlayer({ initialPosition: 5 });
    unmount();
    await new Promise((r) => setTimeout(r, 20));
    expect(saveVideoPosition).not.toHaveBeenCalled();
  });

  it("does not send a 0 position on pagehide before the video loaded", () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal("fetch", fetchSpy);
    renderPlayer({ initialPosition: 5 });
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the current position on pagehide once loaded", () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal("fetch", fetchSpy);
    const { video } = renderPlayer({ initialPosition: 5 });
    loadMetadata(video, 10);
    window.dispatchEvent(new Event("pagehide"));
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("/api/books/b1/position");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body)).toEqual({ position: 5 });
  });

  it("exposes getCurrentTime / seekTo via ref and ignores invalid seeks", () => {
    const { ref, video } = renderPlayer();
    loadMetadata(video);
    act(() => ref.current.seekTo(8));
    expect(ref.current.getCurrentTime()).toBe(8);
    act(() => ref.current.seekTo(-5));
    expect(video.currentTime).toBe(0);
    act(() => ref.current.seekTo(Number.NaN));
    expect(video.currentTime).toBe(0);
  });

  it("renders pin markers only for pins within the duration", () => {
    const { video } = renderPlayer({
      pins: [
        { id: "a", time: 5, text: "in range" },
        { id: "b", time: 500, text: "past end" },
      ],
    });
    loadMetadata(video, 60);
    expect(screen.getAllByRole("button", { name: /jump to note at/i })).toHaveLength(1);
  });

  it("shows an error when the video fails to load", () => {
    const { video } = renderPlayer();
    fireEvent(video, new Event("error"));
    expect(screen.getByRole("alert")).toHaveTextContent(/video failed to load/i);
  });
});
