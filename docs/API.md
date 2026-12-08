# CineVerse API & Socket.IO Reference

Base URL: `/api`

All JSON responses follow a consistent envelope:

```json
{
  "success": true,
  "message": "Success",
  "data": {}
}
```

Errors return appropriate HTTP status codes (`400`, `401`, `403`, `404`, `409`, `416`, `429`, `500`) with `{ "success": false, "message": "..." }`.

---

## 1. Authentication (`/api/auth`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register user (`name`, `email`, `password`). Sets HTTP-only cookie & returns JWT. |
| `POST` | `/api/auth/login` | Public | Login (`email`, `password`). Sets HTTP-only cookie & returns JWT. |
| `POST` | `/api/auth/logout` | Public | Clears `cineverse_token` cookie. |
| `GET` | `/api/auth/me` | Required | Returns authenticated user profile & populated watchlist. |
| `PUT` | `/api/auth/profile` | Required | Updates `name` and `avatar`. |
| `PUT` | `/api/auth/password` | Required | Verifies `currentPassword` and updates to `newPassword`. |

---

## 2. Movies Catalog (`/api/movies`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/movies` | Optional | Paginated catalog (`page`, `limit`, `genre`, `year`, `minRating`, `sort`, `q`). |
| `GET` | `/api/movies/search?q=` | Public | Full-text / regex search across title, description, cast, director, genres. |
| `GET` | `/api/movies/featured` | Public | Hero featured titles. |
| `GET` | `/api/movies/trending` | Public | Sorted by views and rating. |
| `GET` | `/api/movies/recommended` | Public | Sorted by highest rating and recency. |
| `GET` | `/api/movies/genres` | Public | Distinct published genres. |
| `GET` | `/api/movies/genre/:genre` | Public | Titles matching genre. |
| `GET` | `/api/movies/:id` | Optional | Movie details by ObjectId or slug + `similarMovies`. |

---

## 3. Video Streaming Engine (`/api/stream`, `/api/hls`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `HEAD` | `/api/stream/:movieId` | Required | Returns `Accept-Ranges: bytes`, `Content-Length`, and `Content-Type`. |
| `GET` | `/api/stream/:movieId` | Required | Byte-range streaming (`Range: bytes=start-end`, `bytes=start-`, `bytes=-suffix`). Returns `206 Partial Content` (1 MB max chunk window) or `416 Range Not Satisfiable`. |
| `GET` | `/api/hls/:movieId/manifest` | Required | Serves adaptive HLS master playlist (`master.m3u8`) with `480p`, `720p`, and `1080p` variants. |
| `GET` | `/api/hls/:movieId/*` | Required | Serves variant `.m3u8` playlists and `.ts` media segments. |

---

## 4. Watchlist & Watch History

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/watchlist` | Required | Get user's saved watchlist. |
| `POST` | `/api/watchlist/:movieId` | Required | Add movie to watchlist. |
| `DELETE` | `/api/watchlist/:movieId` | Required | Remove movie from watchlist. |
| `GET` | `/api/history` | Required | Get user's watch history sorted by `updatedAt`. |
| `PUT` | `/api/history/:movieId` | Required | Upsert watch progress (`currentTime`, `duration`). |
| `DELETE` | `/api/history/:movieId` | Required | Remove watch history entry. |

---

## 5. Watch Party REST & Socket.IO (`/api/rooms`)

### REST
- `POST /api/rooms` — Create Watch Party room (`{ movieId, isPrivate }`). Returns `roomCode`.
- `GET /api/rooms/:roomCode` — Fetch room metadata and recent chat history.
- `POST /api/rooms/:roomCode/join` — Join room as participant.

### Socket.IO Events (Authenticated via `auth.token` or Cookie)
- Client → Server: `room:create`, `room:join`, `room:leave`, `playback:play` (Host only), `playback:pause` (Host only), `playback:seek` (Host only), `playback:heartbeat` (Host only), `chat:message`, `reaction:send`
- Server → Client: `room:state`, `playback:play`, `playback:pause`, `playback:seek`, `playback:heartbeat`, `chat:message`, `reaction:send`, `participant:joined`, `participant:left`, `party:error`

---

## 6. Admin (`/api/admin`, Role: `admin`)

- `GET /api/admin/dashboard` — Totals (`totalUsers`, `totalMovies`, `totalWatchSessions`, `activeWatchParties`), top movies, recent activity, genre stats.
- `GET /api/admin/users` — List all users.
- `PUT /api/admin/users/:id/role` — Update user role (`user` / `admin`).
- `POST /api/admin/movies` — Create movie.
- `PUT /api/admin/movies/:id` — Update movie.
- `DELETE /api/admin/movies/:id` — Delete movie & cascade clean history/watchlist.
- `POST /api/admin/movies/:id/transcode` — Start FFmpeg adaptive HLS transcoding (`480p`, `720p`, `1080p`).
- `POST /api/admin/movies/:id/live` — Start/stop authorized live RTMP/SRT FFmpeg HLS ingest.
- `POST /api/admin/upload/image` — Multer poster/backdrop upload.
- `POST /api/admin/upload/video` — Multer video source upload.
