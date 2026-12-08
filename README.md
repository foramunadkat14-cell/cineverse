# CineVerse — Full-Stack Live Movie Streaming Platform

**CineVerse** is a production-oriented OTT movie streaming platform built with **React 19, Vite, Tailwind CSS 4, Node.js, Express, MongoDB/Mongoose, FFmpeg, HLS.js, and Socket.IO**.

It implements:
- **HTTP Byte-Range Video Streaming (`206 Partial Content` / `416 Range Not Satisfiable`)** using Node.js `fs.createReadStream()` with backpressure-safe piping, 1 MB chunk windows, `HEAD` support, path-traversal protection, and stream abort cleanup.
- **Adaptive HLS Streaming (`480p / 720p / 1080p`)** via FFmpeg transcoding, `.m3u8` master/variant playlists, `.ts` segments, HLS.js adaptive bitrate switching, error recovery, and an authorized live-ingest pipeline (`RTMP/SRT -> FFmpeg -> HLS`).
- **Real-Time Watch Party Synchronization** over Socket.IO with private room codes, host-authoritative playback controls, periodic heartbeats, dual-mode drift correction (playback-rate micro-adjustments for minor drift and seek correction for `>1.5s` drift), live chat, and floating emoji reactions.
- **Complete Full-Stack Features**: JWT + HTTP-only cookie authentication, role-based access control (`user` / `admin`), Watchlist, Continue Watching / Watch History (15s throttled auto-save), Explore filtering & pagination, and an Admin Control Center with Multer uploads and FFmpeg HLS job triggers.

---

## Project Structure

```
cineverse/
├── client/                 # React + Vite + Tailwind CSS 4 frontend
│   ├── src/
│   │   ├── components/     # Navbar, Footer, HeroBanner, MovieCard, VideoPlayer
│   │   ├── context/        # AuthContext (JWT + watchlist state)
│   │   ├── pages/          # All 11 application pages
│   │   ├── services/       # Axios API client & movieService
│   │   └── utils/          # URL & timecode formatters
│   ├── vercel.json         # SPA routing rewrites for Vercel
│   └── .env.example
├── server/                 # Express + Mongoose + Socket.IO backend
│   ├── config/             # Environment & MongoDB connection (Atlas + dev memory fallback)
│   ├── controllers/        # Auth, Movies, Stream, Watchlist, History, Rooms, Admin
│   ├── middleware/         # JWT auth, role guard, Multer uploads, central error handler
│   ├── models/             # User, Movie, WatchHistory, WatchParty, WatchPartyMessage
│   ├── routes/             # REST API routes
│   ├── services/           # rangeParser, storageService (Local + S3), hlsService, seedService
│   ├── sockets/            # Watch Party Socket.IO server
│   ├── scripts/            # Demo media generator & DB seed script
│   ├── tests/              # Vitest + Supertest + Socket.IO integration tests
│   └── .env.example
├── docs/
│   ├── API.md
│   └── DEPLOYMENT.md
├── render.yaml
└── package.json
```

---

## Local Development Setup

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in both `server/` and `client/`:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
> **Note:** For local development without MongoDB Atlas, set `USE_IN_MEMORY_DB=true` in `server/.env` (or leave `MONGODB_URI` blank in development) — the server automatically starts a local `mongodb-memory-server` instance, generates playable demo MP4/HLS streams, and seeds the database.

### 3. Generate Demo Media & Seed Database
```bash
npm --prefix server run generate-media
npm --prefix server run seed
```

### 4. Start Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`

### Demo Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `admin@cineverse.demo` | `Admin@1234` |
| Viewer | `viewer@cineverse.demo` | `Viewer@1234` |
| Guest | `guest@cineverse.demo` | `Guest@1234` |

---

## Running Tests & Build
```bash
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```

---

## Documentation
- [API & Socket.IO Reference](./docs/API.md)
- [Production Deployment Guide (GitHub, Atlas, Render, Vercel, S3)](./docs/DEPLOYMENT.md)
