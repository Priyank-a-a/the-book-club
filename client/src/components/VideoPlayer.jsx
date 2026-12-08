import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { friendlyError, saveVideoPosition } from "../api.js";

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const VideoPlayer = forwardRef(function VideoPlayer(
  { bookId, src, initialPosition = 0, onPositionSaved, onTimeUpdate },
  ref,
) {
  const videoRef = useRef(null);
  const lastSavedRef = useRef(null);
  const saveInFlightRef = useRef(null);
  const resumeAppliedRef = useRef(false);
  const initialPositionRef = useRef(initialPosition || 0);
  const seekingRef = useRef(false);

  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [displayTime, setDisplayTime] = useState(initialPosition || 0);

  initialPositionRef.current = initialPosition || 0;

  useImperativeHandle(ref, () => ({
    getCurrentTime() {
      return videoRef.current?.currentTime ?? 0;
    },
    seekTo(seconds) {
      const video = videoRef.current;
      if (!video || !Number.isFinite(seconds)) return;
      video.currentTime = Math.max(0, seconds);
    },
  }));

  async function persistPosition(reason) {
    const video = videoRef.current;
    if (!video || !bookId) return;

    const position = Number(video.currentTime.toFixed(2));
    if (
      lastSavedRef.current !== null &&
      Math.abs(lastSavedRef.current - position) < 0.5 &&
      reason !== "force"
    ) {
      return;
    }

    if (saveInFlightRef.current) {
      try {
        await saveInFlightRef.current;
      } catch {
        // continue
      }
    }

    const request = saveVideoPosition(bookId, position)
      .then((data) => {
        lastSavedRef.current = data.videoPosition;
        onPositionSaved?.(data.videoPosition);
        setStatus(`Saved at ${formatTime(data.videoPosition)}`);
        setError("");
        return data;
      })
      .catch((err) => {
        setError(friendlyError(err, "Could not save playback position."));
        throw err;
      })
      .finally(() => {
        if (saveInFlightRef.current === request) {
          saveInFlightRef.current = null;
        }
      });

    saveInFlightRef.current = request;
    return request;
  }

  async function handlePlay() {
    const video = videoRef.current;
    if (!video) return;
    try {
      await video.play();
      setIsPlaying(true);
      setError("");
    } catch (err) {
      setError(err.message || "Could not play video");
      setIsPlaying(false);
    }
  }

  function handlePause() {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    setIsPlaying(false);
  }

  function handleSeekInput(event) {
    const next = Number(event.target.value);
    seekingRef.current = true;
    setDisplayTime(next);
    onTimeUpdate?.(next);
  }

  function handleSeekCommit(event) {
    const video = videoRef.current;
    const next = Number(event.target.value);
    seekingRef.current = false;
    if (!video || !Number.isFinite(next)) return;
    video.currentTime = Math.max(0, Math.min(next, duration || next));
    setDisplayTime(video.currentTime);
    onTimeUpdate?.(video.currentTime);
    persistPosition("seeked");
  }

  useEffect(() => {
    resumeAppliedRef.current = false;
    lastSavedRef.current = null;
    setIsPlaying(false);
    setDuration(0);
    const start = initialPositionRef.current || 0;
    setDisplayTime(start);
    setStatus(start > 0 ? `Will resume near ${formatTime(start)}` : "");
    setError("");
  }, [bookId, src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    function applyResume() {
      if (resumeAppliedRef.current) return;
      const target = Number(initialPositionRef.current) || 0;
      if (target > 0 && Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = Math.min(target, Math.max(0, video.duration - 0.25));
      }
      resumeAppliedRef.current = true;
      setDisplayTime(video.currentTime);
    }

    function handleLoadedMetadata() {
      setDuration(video.duration || 0);
      applyResume();
    }

    function handleTimeUpdate() {
      if (seekingRef.current) return;
      setDisplayTime(video.currentTime);
      onTimeUpdate?.(video.currentTime);
    }

    function handlePlayEvent() {
      setIsPlaying(true);
    }

    function handlePauseEvent() {
      setIsPlaying(false);
      persistPosition("pause");
    }

    function handleSeeked() {
      if (seekingRef.current) return;
      setDisplayTime(video.currentTime);
      onTimeUpdate?.(video.currentTime);
      persistPosition("seeked");
    }

    function handleEnded() {
      setIsPlaying(false);
      persistPosition("force");
    }

    function handleVideoError() {
      setError(
        "Video failed to load. Check that /videos/intro.mp4 exists in client/public.",
      );
      setIsPlaying(false);
    }

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("play", handlePlayEvent);
    video.addEventListener("pause", handlePauseEvent);
    video.addEventListener("seeked", handleSeeked);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("error", handleVideoError);

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    }

    const intervalId = window.setInterval(() => {
      if (!video.paused && !video.ended) {
        persistPosition("interval");
      }
    }, 5000);

    function handlePageHide() {
      const position = Number(video.currentTime.toFixed(2));
      if (!bookId || !Number.isFinite(position)) return;
      try {
        fetch(`/api/books/${bookId}/position`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ position }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // ignore
      }
    }

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("play", handlePlayEvent);
      video.removeEventListener("pause", handlePauseEvent);
      video.removeEventListener("seeked", handleSeeked);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("error", handleVideoError);
      window.clearInterval(intervalId);
      window.removeEventListener("pagehide", handlePageHide);
      persistPosition("force");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, src]);

  return (
    <section className="panel">
      <h2 className="panel-title">Intro video</h2>
      <p className="status video-caption">
        Shared sample MP4 for every book. Use Play, Pause, and the seek bar —
        position is saved so refresh resumes here.
      </p>

      <div className="video-shell">
        <video
          ref={videoRef}
          className="book-video"
          src={src}
          playsInline
          preload="metadata"
        >
          Sorry, your browser does not support embedded videos.
        </video>

        <div className="video-controls" role="group" aria-label="Video controls">
          <div className="btn-row">
            <button
              type="button"
              className="btn primary"
              onClick={handlePlay}
              disabled={isPlaying}
              aria-pressed={isPlaying}
            >
              Play
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={handlePause}
              disabled={!isPlaying}
              aria-pressed={!isPlaying}
            >
              Pause
            </button>
          </div>

          <label className="seek-label" htmlFor={`seek-${bookId}`}>
            Seek
          </label>
          <input
            id={`seek-${bookId}`}
            className="seek-slider"
            type="range"
            min={0}
            max={duration || Math.max(displayTime, 1)}
            step={0.1}
            value={Math.min(displayTime, duration || displayTime || 0)}
            onChange={handleSeekInput}
            onMouseUp={handleSeekCommit}
            onTouchEnd={handleSeekCommit}
            onKeyUp={handleSeekCommit}
            aria-valuemin={0}
            aria-valuemax={duration || 0}
            aria-valuenow={displayTime}
            aria-label="Seek video position"
          />

          <div className="video-meta">
            <span>
              {formatTime(displayTime)} / {formatTime(duration)}
            </span>
            {status && <span className="video-status">{status}</span>}
          </div>
        </div>
      </div>

      {error && (
        <p className="error inline" role="alert">
          {error}
        </p>
      )}
    </section>
  );
});

export default VideoPlayer;
