# CineVerse Production Deployment Guide

This guide covers deploying **CineVerse** using:
- **GitHub** (source repository)
- **MongoDB Atlas** (managed production database)
- **Render Web Service** (Express.js API, Socket.IO, HTTP 206 streaming, FFmpeg HLS)
- **Vercel** (React + Vite frontend)
- **S3-compatible Object Storage** (AWS S3 / Cloudflare R2 / Backblaze B2)

---

## 1. Push Source Code to GitHub

1. Create a new repository on GitHub (e.g. `cineverse`).
2. From the project root:
   ```bash
   git init
   git add .
   git commit -m "feat: initial CineVerse full-stack streaming platform"
   git branch -M main
   git remote add origin https://github.com/<your-username>/cineverse.git
   git push -u origin main
   ```

---

## 2. Configure MongoDB Atlas

1. Create a free/shared M0 or dedicated cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with read/write access to the `cineverse` database.
3. Under **Network Access**, allow connections from your Render egress IPs (or `0.0.0.0/0` if using dynamic Render IPs).
4. Copy the connection string:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cineverse?retryWrites=true&w=majority`

---

## 3. Configure S3-Compatible Storage (Recommended for Production Video)

Create a bucket (e.g., `cineverse-media`) on Cloudflare R2, AWS S3, or Backblaze B2 and generate an Access Key + Secret Key:
- `STORAGE_DRIVER=s3`
- `STORAGE_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com` (omit for standard AWS S3)
- `STORAGE_REGION=auto` (or `us-east-1` for AWS S3)
- `STORAGE_BUCKET=cineverse-media`
- `STORAGE_ACCESS_KEY=<your-access-key>`
- `STORAGE_SECRET_KEY=<your-secret-key>`

*(For quick demos without S3, set `STORAGE_DRIVER=local` and attach a Render Persistent Disk mounted at `server/media` and `server/uploads`.)*

---

## 4. Deploy Backend to Render Web Service

1. In Render Dashboard, choose **New → Web Service** (or **New → Blueprint** using `render.yaml`).
2. Connect your GitHub repository and set:
   - **Root Directory**: `server`
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npm run generate-media`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Add Environment Variables:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `MONGODB_URI=<your-atlas-uri>`
   - `JWT_SECRET=<64-char-random-hex>`
   - `COOKIE_SECRET=<64-char-random-hex>`
   - `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
   - `STORAGE_DRIVER=local` (or `s3` with `STORAGE_*` variables)
4. Deploy and once live, run the seed script once via Render Shell:
   ```bash
   npm run seed
   ```
5. Verify health endpoint:
   `https://<your-render-service>.onrender.com/api/health`

---

## 5. Deploy Frontend to Vercel

1. In Vercel Dashboard (or `vercel --prod` from `client/`):
   - **Framework Preset**: `Vite`
   - **Root Directory**: `client`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
2. Configure Environment Variables in Vercel:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
3. Deploy! (`client/vercel.json` handles SPA client-side routing rewrites automatically.)
4. Update `CLIENT_URL` on Render to match your exact live Vercel URL so CORS and secure cookies (`SameSite=None; Secure`) work cleanly.

---

## 6. Post-Deployment Verification Checklist

1. **Auth**: Register & login on the live Vercel domain; confirm JWT cookie / Bearer auth persists.
2. **MP4 HTTP 206**: Open DevTools Network tab on `/watch/:id` and confirm `GET /api/stream/:movieId` returns `206 Partial Content` with `Content-Range` and `Accept-Ranges: bytes`.
3. **Adaptive HLS**: Open `Orbital Horizon` (HLS) and verify `/api/hls/:id/manifest` + `480p/720p/1080p` quality switching.
4. **Watch Party**: Open two separate browser sessions (Host + Guest), create a room, and test synchronized Play/Pause/Seek, live chat, and emoji reactions.
