import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { MEDIA_ROOT, UPLOADS_ROOT } from '../middleware/uploadMiddleware.js';
import { getFFmpegBinary } from './hlsService.js';

function runFFmpegCommand(args) {
  return new Promise((resolve, reject) => {
    const bin = getFFmpegBinary();
    const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
  });
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPosterSvg({ title, subtitle, genres, year, accentA, accentB }) {
  const safeTitle = escapeXml(title);
  const safeSub = escapeXml(subtitle);
  const safeGenres = escapeXml(genres.join(' • '));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#08090D"/>
      <stop offset="50%" stop-color="${accentA}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${accentB}" stop-opacity="0.88"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="35%" r="55%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="60%" stop-color="${accentB}" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="#08090D" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#08090D" stop-opacity="0.1"/>
      <stop offset="65%" stop-color="#08090D" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#08090D" stop-opacity="0.98"/>
    </linearGradient>
  </defs>
  <rect width="600" height="900" fill="#08090D"/>
  <rect width="600" height="900" fill="url(#bg)"/>
  <circle cx="300" cy="310" r="240" fill="url(#glow)"/>
  <circle cx="300" cy="310" r="145" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2"/>
  <circle cx="300" cy="310" r="95" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-dasharray="8 8" stroke-width="1.5"/>
  <rect width="600" height="900" fill="url(#fade)"/>
  <rect x="36" y="36" width="176" height="32" rx="16" fill="#08090D" fill-opacity="0.7" stroke="#ffffff" stroke-opacity="0.2"/>
  <text x="124" y="57" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" letter-spacing="1.8">CINEVERSE DEMO</text>
  <text x="44" y="700" fill="${accentB}" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" letter-spacing="2.2">${safeGenres.toUpperCase()} • ${year}</text>
  <text x="44" y="758" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="800">${safeTitle}</text>
  <text x="44" y="802" fill="#CBD5E1" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="400">${safeSub}</text>
  <rect x="44" y="832" width="120" height="4" rx="2" fill="${accentB}"/>
</svg>`;
}

function buildBackdropSvg({ title, subtitle, genres, year, accentA, accentB }) {
  const safeTitle = escapeXml(title);
  const safeSub = escapeXml(subtitle);
  const safeGenres = escapeXml(genres.join(' • '));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#08090D"/>
      <stop offset="48%" stop-color="${accentA}" stop-opacity="0.68"/>
      <stop offset="100%" stop-color="${accentB}" stop-opacity="0.82"/>
    </linearGradient>
    <radialGradient id="orb" cx="72%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.24"/>
      <stop offset="55%" stop-color="${accentB}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#08090D" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vignette" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#08090D" stop-opacity="0.92"/>
      <stop offset="55%" stop-color="#08090D" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#08090D" stop-opacity="0.75"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="#08090D"/>
  <rect width="1600" height="900" fill="url(#bg)"/>
  <circle cx="1140" cy="360" r="460" fill="url(#orb)"/>
  <circle cx="1140" cy="360" r="270" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="1140" cy="360" r="180" fill="none" stroke="#ffffff" stroke-opacity="0.1" stroke-dasharray="10 10" stroke-width="2"/>
  <rect width="1600" height="900" fill="url(#vignette)"/>
  <text x="110" y="640" fill="#94A3B8" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600" letter-spacing="3">${safeGenres.toUpperCase()} • ${year}</text>
  <text x="110" y="715" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="68" font-weight="800">${safeTitle}</text>
  <text x="110" y="768" fill="#CBD5E1" font-family="system-ui, -apple-system, sans-serif" font-size="26">${safeSub}</text>
</svg>`;
}

export const DEMO_MOVIE_DEFINITIONS = [
  {
    slug: 'orbital-horizon-demo',
    title: 'Orbital Horizon',
    subtitle: 'Original CineVerse Sci-Fi Demo Feature',
    description:
      'When a deep-space telemetry array detects an impossible gravitational echo beyond Saturn, flight engineer Aria Vance leads a high-stakes mission across uncharted orbital corridors. (Original CineVerse Public-Domain/Synthetic Demo Stream)',
    genres: ['Sci-Fi', 'Adventure'],
    releaseYear: 2025,
    duration: 24,
    rating: 9.1,
    cast: ['Aria Vance', 'Marcus Thorne', 'Dr. Lin Zhao'],
    director: 'Elena Rostova',
    videoType: 'hls',
    videoFile: 'sample-orbital.mp4',
    isFeatured: true,
    accentA: '#3B0764',
    accentB: '#38BDF8',
    viewsCount: 18420,
  },
  {
    slug: 'neon-protocol-demo',
    title: 'Neon Protocol',
    subtitle: 'Cybernetic Thriller Demo Stream',
    description:
      'In a rain-slicked megacity powered by neural relays, an ethical security architect races against a 12-hour blackout to stop an unauthorized memory-vault breach. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Action', 'Thriller', 'Sci-Fi'],
    releaseYear: 2025,
    duration: 24,
    rating: 8.8,
    cast: ['Kael Mercer', 'Sora Takahashi', 'Devon Cross'],
    director: 'Julian Park',
    videoType: 'mp4',
    videoFile: 'sample-neon.mp4',
    isFeatured: true,
    accentA: '#1E1B4B',
    accentB: '#A855F7',
    viewsCount: 15910,
  },
  {
    slug: 'echoes-of-solstice-demo',
    title: 'Echoes of Solstice',
    subtitle: 'Atmospheric Drama Showcase',
    description:
      'Two estranged siblings reunite at a remote Nordic observatory during the longest night of winter, uncovering the audio archive their astrophysicist mother left behind. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Drama', 'Romance'],
    releaseYear: 2024,
    duration: 24,
    rating: 8.6,
    cast: ['Freya Lindqvist', 'Noah Sterling', 'Henrik Holm'],
    director: 'Maren Solberg',
    videoType: 'mp4',
    videoFile: 'sample-orbital.mp4',
    isFeatured: false,
    accentA: '#0F172A',
    accentB: '#60A5FA',
    viewsCount: 11240,
  },
  {
    slug: 'crimson-frequency-demo',
    title: 'Crimson Frequency',
    subtitle: 'Supernatural Horror Demo Reel',
    description:
      'A nocturnal sound designer restoring magnetic reels from an abandoned coastal radio station begins capturing broadcasts from ships that vanished decades ago. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Horror', 'Thriller'],
    releaseYear: 2024,
    duration: 24,
    rating: 8.3,
    cast: ['Clara Moreau', 'Victor Hale', 'Iris Bennett'],
    director: 'Damian Voss',
    videoType: 'mp4',
    videoFile: 'sample-crimson.mp4',
    isFeatured: false,
    accentA: '#450A0A',
    accentB: '#F43F5E',
    viewsCount: 13870,
  },
  {
    slug: 'the-midnight-audition-demo',
    title: 'The Midnight Audition',
    subtitle: 'Ensemble Comedy Showcase',
    description:
      'After an independent theater accidentally double-books a Shakespearean tragedy and a chaotic improv finals night, the rival casts have one rehearsal to merge both shows. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Comedy', 'Drama'],
    releaseYear: 2025,
    duration: 24,
    rating: 8.2,
    cast: ['Leo Alvarez', 'Maya Kapoor', 'Toby Finch'],
    director: 'Samira Haddad',
    videoType: 'mp4',
    videoFile: 'sample-neon.mp4',
    isFeatured: false,
    accentA: '#312E81',
    accentB: '#F59E0B',
    viewsCount: 9540,
  },
  {
    slug: 'atlas-of-tides-demo',
    title: 'Atlas of Tides',
    subtitle: 'Oceanic Adventure Documentary',
    description:
      'An expedition vessel charts bioluminescent trenches across the South Pacific, pairing live sonar mapping with breathtaking deep-water cinematography. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Adventure', 'Action'],
    releaseYear: 2023,
    duration: 24,
    rating: 8.9,
    cast: ['Capt. Owen Brooks', 'Dr. Nala Okafor'],
    director: 'Mateo Silva',
    videoType: 'mp4',
    videoFile: 'sample-orbital.mp4',
    isFeatured: true,
    accentA: '#042F2E',
    accentB: '#2DD4BF',
    viewsCount: 14200,
  },
  {
    slug: 'starlight-correspondence-demo',
    title: 'Starlight Correspondence',
    subtitle: 'Romantic Sci-Fi Anthology',
    description:
      'Separated by light-delay across lunar and Martian research outposts, two composers collaborate on a symphony through time-stamped video letters. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Romance', 'Sci-Fi'],
    releaseYear: 2024,
    duration: 24,
    rating: 8.4,
    cast: ['Hana Sato', 'Liam O’Connor'],
    director: 'Claire Dubois',
    videoType: 'mp4',
    videoFile: 'sample-neon.mp4',
    isFeatured: false,
    accentA: '#4C1D95',
    accentB: '#EC4899',
    viewsCount: 10330,
  },
  {
    slug: 'velvet-cipher-demo',
    title: 'Velvet Cipher',
    subtitle: 'Espionage Action Feature',
    description:
      'A retired cryptographer is pulled back into service across Prague and Vienna when a legacy satellite key resurfaces on an underground auction network. (Original CineVerse Synthetic Demo Stream)',
    genres: ['Action', 'Thriller'],
    releaseYear: 2023,
    duration: 24,
    rating: 8.5,
    cast: ['Roman Koval', 'Nadia Petrov', 'Ethan Cole'],
    director: 'Marcus Chen',
    videoType: 'mp4',
    videoFile: 'sample-crimson.mp4',
    isFeatured: false,
    accentA: '#1E293B',
    accentB: '#8B5CF6',
    viewsCount: 12190,
  },
  {
    slug: 'big-buck-bunny-open-hls',
    title: 'Big Buck Bunny (Open HLS Demo)',
    subtitle: 'Blender Foundation Creative Commons Stream',
    description:
      'Official Blender Foundation open-movie test stream encoded for adaptive HLS playback testing. Licensed under Creative Commons Attribution 3.0.',
    genres: ['Comedy', 'Adventure'],
    releaseYear: 2008,
    duration: 596,
    rating: 8.7,
    cast: ['Bunny', 'Frank', 'Rinky', 'Gamera'],
    director: 'Sacha Goedegebure',
    videoType: 'hls',
    videoFile: 'sample-orbital.mp4',
    externalHlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    isFeatured: false,
    accentA: '#14532D',
    accentB: '#22C55E',
    viewsCount: 16500,
  },
];

export async function ensureDemoMediaAssets() {
  const postersDir = path.join(UPLOADS_ROOT, 'posters');
  const backdropsDir = path.join(UPLOADS_ROOT, 'backdrops');
  const subtitlesDir = path.join(UPLOADS_ROOT, 'subtitles');
  const samplesDir = path.join(MEDIA_ROOT, 'samples');

  await Promise.all([
    fs.promises.mkdir(postersDir, { recursive: true }),
    fs.promises.mkdir(backdropsDir, { recursive: true }),
    fs.promises.mkdir(subtitlesDir, { recursive: true }),
    fs.promises.mkdir(samplesDir, { recursive: true }),
  ]);

  // Create WebVTT subtitle file for demo playback
  const vttPath = path.join(subtitlesDir, 'sample-en.vtt');
  if (!fs.existsSync(vttPath)) {
    const vtt = `WEBVTT

00:00:00.500 --> 00:00:05.500
[CineVerse Audio Engine] Adaptive streaming & byte-range transport active.

00:00:06.000 --> 00:00:12.000
Synchronized playback ready — use Watch Party for multi-viewer sessions.

00:00:12.500 --> 00:00:19.000
Switch resolutions (480p / 720p / 1080p) or playback speed anytime.

00:00:19.500 --> 00:00:24.000
CineVerse Demo Stream — Original Synthetic Showcase.
`;
    await fs.promises.writeFile(vttPath, vtt, 'utf8');
  }

  // Generate SVG posters & backdrops for every demo movie
  for (const item of DEMO_MOVIE_DEFINITIONS) {
    const posterPath = path.join(postersDir, `${item.slug}.svg`);
    const backdropPath = path.join(backdropsDir, `${item.slug}.svg`);
    if (!fs.existsSync(posterPath)) {
      await fs.promises.writeFile(posterPath, buildPosterSvg(item), 'utf8');
    }
    if (!fs.existsSync(backdropPath)) {
      await fs.promises.writeFile(backdropPath, buildBackdropSvg(item), 'utf8');
    }
  }

  // Generate 3 compact, valid MP4 videos (24s each, +faststart moov atom at front)
  const videoSpecs = [
    {
      filename: 'sample-orbital.mp4',
      filter: 'testsrc2=size=1280x720:rate=24',
      freq: 220,
    },
    {
      filename: 'sample-neon.mp4',
      filter: 'smptehdbars=size=1280x720:rate=24',
      freq: 330,
    },
    {
      filename: 'sample-crimson.mp4',
      filter: 'testsrc=size=1280x720:rate=24',
      freq: 196,
    },
  ];

  for (const spec of videoSpecs) {
    const outPath = path.join(samplesDir, spec.filename);
    if (!fs.existsSync(outPath)) {
      await runFFmpegCommand([
        '-y',
        '-f',
        'lavfi',
        '-i',
        spec.filter,
        '-f',
        'lavfi',
        '-i',
        `sine=frequency=${spec.freq}:sample_rate=44100`,
        '-t',
        '24',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '28',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        outPath,
      ]);
    }
  }
}
