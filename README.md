# Book Club Notes

Full-stack book club app: browse books, watch a shared intro video, and keep notes pinned to video moments.

**Stack:** React (Vite) · Node.js / Express · MongoDB Atlas (free) · Vercel (free)

**Live demo:** _add your Vercel URL here after deploy_

## Current status

**Phases 0–6 + bonuses done.** Put your live Vercel URL at the top of this README.

| Area | Status |
| --- | --- |
| Books list + All/Fiction/Nonfiction filter | Done |
| Book detail | Done |
| Notes CRUD + validation JSON errors | Done |
| Automated API tests | Done (`npm test`) |
| Video play / pause / seek + resume position (resumes after a browser refresh or server restart + refresh; in-app navigation and fresh visits start at 0:00) | Done |
| Pin notes to video time + click-to-seek | Done |
| Edit note keeps original `pinTime` | Done |
| Mobile + loading + clear errors | Done |
| No sign-in (one demo reader) | Done |
| Vercel deploy | Done |
| AI summary bonus (stream ≤5 bullets, 10/day) | Done |
| Docker Compose bonus | Done |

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

Runs the API suite (`node --test`, needs local MongoDB; uses throwaway `book-club-notes-test*` databases and a fake Groq stream) and the UI suite (Vitest + React Testing Library in jsdom). Run either alone with `npm test --prefix server` or `npm test --prefix client`.

All tested scenarios, edge cases, and breakages found during exploratory testing are listed in [`test-scenarios.csv`](test-scenarios.csv).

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
| `CLIENT_ORIGIN` | Your Vercel URL, e.g. `https://your-app.vercel.app` (comma-separate several). Only these origins, localhost:5173 and the current deployment's `VERCEL_URL` pass CORS. |
| `GROQ_API_KEY` | Free Groq key for AI summary (optional but needed for Summarise) |
| `SUMMARY_DAILY_LIMIT` | `10` (optional) |

Do **not** commit `.env`.

## Bonus: AI summary

On a book page, **Summarise** sends that book’s notes to Groq from the **server** and streams up to 5 bullets. With no notes, the model is skipped. Cap: 10 summaries/day (demo reader), tracked in MongoDB.

Local/Vercel: set `GROQ_API_KEY` (https://console.groq.com).

## Bonus: Docker Compose

```bash
# optional: export GROQ_API_KEY=... for summaries inside Docker
docker compose up --build
```

- App: http://localhost:8080  
- API: http://localhost:4000  
- MongoDB: localhost:27017  

One `docker compose up` starts web + API + database.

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

## Known limitations

- Free **Vercel cold starts** and Atlas spin-up can make the first request after idle slower; the UI shows loading states.
- AI summary needs `GROQ_API_KEY`; without it, Summarise returns a clear server error.
- Seed is idempotent: it does not wipe existing books.
- One shared demo reader (no accounts / auth), as required.

## AI usage

AI agents (Cursor) were used. See [`ai-logs/README.md`](ai-logs/README.md) for:

- where to put unedited chat/session exports
- one concrete AI mistake (broken remote MP4 URL → 403) and how manual testing caught it

## Reviewer checklist

1. Clone → copy `.env.example` → set `MONGODB_URI` → `npm install` (root/server/client) → `npm run seed` → `npm run dev`
2. `npm test`
3. Open live Vercel URL and exercise books, notes, video resume, pinned seeks, and Summarise (with `GROQ_API_KEY`)
4. Optional: `docker compose up --build`
