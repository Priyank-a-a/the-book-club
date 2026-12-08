# AI logs

This project was built with Cursor AI agents.

## What to include for reviewers

1. Export unedited chat/session transcripts from Cursor (or link them here).
2. Place exports in this folder, for example:
   - `ai-logs/phase-0-to-6-session.md`
   - or PDF/HTML exports from the chat UI

## One thing the AI got wrong (and how it was caught)

**Issue:** The first video source used a public Google sample MP4 URL  
(`commondatastorage.googleapis.com/.../ForBiggerEscapes.mp4`).

**What went wrong:** That URL returns **HTTP 403**, so the intro video never played in the browser even though the player UI rendered.

**How it was caught:** Manual testing — Play did nothing / media failed to load. Checking the URL with `curl -I` confirmed `403 Forbidden`.

**Fix:** Switched to a local sample at `client/public/videos/intro.mp4` (copied from a downloaded `mov_bbb.mp4`), updated all book `videoUrl` values, and added explicit Play / Pause / Seek controls.
