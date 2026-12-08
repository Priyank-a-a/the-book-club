# Book Club Notes

Full-stack book club app: browse books, watch a shared intro video, and keep notes pinned to video moments.

**Stack:** React (Vite) · Node.js / Express · MongoDB Atlas (free) · Vercel (free)

**Live demo:** _add your Vercel URL here after deploy_

## Current status

**Phases 0–6 done** (core assignment + free-tier deploy pack).  
Add the live Vercel URL at the top of this README after you deploy.

| Area | Status |
| --- | --- |
| Books list + All/Fiction/Nonfiction filter | Done |
| Book detail | Done |
| Notes CRUD + validation JSON errors | Done |
| Automated API tests | Done (`npm test`) |
| Video play / pause / seek + resume position | Done |
| Pin notes to video time + click-to-seek | Done |
| Mobile + loading + clear errors | Done |
| No sign-in (one demo reader) | Done |
| Vercel-ready API + static frontend | Done |
| AI summary / Docker bonuses | Not implemented |

## Prerequisites

- Node.js 18+ (20.x recommended)
- Free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) M0 cluster (required for Vercel)
- Local MongoDB is fine for development only

## Setup (local)

```bash
cd book-club-notes
cp .env.example .env
# Set MONGODB_URI (local or Atlas)
npm install
npm install --prefix server
npm install --prefix client
npm run seed
```

### Atlas (free) tips

1. Create an **M0** cluster.
2. **Database Access** → user + password.
3. **Network Access** → allow your IP, or `0.0.0.0/0` for demos/Vercel.
4. Connect → Drivers → copy URI into `.env` as `MONGODB_URI`.
5. Use database name `book-club-notes` in the URI path.

## Run locally

```bash
npm run dev
```

| URL | Purpose |
| --- | --- |
| http://localhost:5173 | React UI (Vite proxies `/api`) |
| http://localhost:4000/api/health | API health + Mongo ping |
| http://localhost:4000/api/books | Book list |

## Test

```bash
npm test
```

Covers empty notes, notes over 2000 characters, unknown book IDs, and basic CRUD.

## Shared sample video

Every book uses:

`client/public/videos/intro.mp4` → `/videos/intro.mp4`

Replace it with your assignment sample:

```bash
cp "/path/to/your-video.mp4" client/public/videos/intro.mp4
```

Then hard-refresh. To rewrite stored URLs after changing `SAMPLE_VIDEO_URL`:

```bash
npm run update:video-url --prefix server
```

## Deploy on Vercel (free)

### 1. Push to GitHub

Create a GitHub repo and push this project (grant the reviewer access).

### 2. Import in Vercel

- Import the GitHub repo in [Vercel](https://vercel.com)
- Framework preset can be **Other**
- Install / build / output are already set in `vercel.json`

### 3. Environment variables (Project → Settings → Environment Variables)

| Name | Value |
| --- | --- |
| `MONGODB_URI` | Atlas connection string (required) |
| `SAMPLE_VIDEO_URL` | `/videos/intro.mp4` (optional; this is the default) |
| `CLIENT_ORIGIN` | Your Vercel URL, e.g. `https://your-app.vercel.app` |

Do **not** commit `.env`.

### 4. Deploy

Redeploy after saving env vars. On first API request the app **auto-seeds** five books if the database is empty.

### 5. Smoke-check the live URL

- `/` — book list + filters
- Open a book — video play/pause/seek, notes, pins
- `/api/health` — should report Mongo ping OK

## Project layout

```
book-club-notes/
  api/index.js              # Vercel serverless → Express
  client/                   # React (Vite) + public/videos
  server/                   # Express + Mongoose + seed + tests
  ai-logs/                  # AI session notes / exports
  vercel.json
  .env.example
```

## Known limitations / unfinished work

- **AI Summarise** bonus and **Docker Compose** bonus are not implemented.
- Free **Vercel cold starts** and Atlas spin-up can make the first request after idle slower; the UI shows loading states.
- Seed is idempotent: it does not wipe existing books.
- One shared demo reader (no accounts / auth), as required.

## AI usage

AI agents (Cursor) were used. See [`ai-logs/README.md`](ai-logs/README.md) for:

- where to put unedited chat/session exports
- one concrete AI mistake (broken remote MP4 URL → 403) and how manual testing caught it

## Reviewer checklist

1. Clone → copy `.env.example` → set `MONGODB_URI` → `npm install` (root/server/client) → `npm run seed` → `npm run dev`
2. `npm test`
3. Open live Vercel URL (once deployed) and exercise books, notes, video resume, and pinned seeks
