export const API_BASE_URL =
  import.meta.env.VITE_API_URL || '/api';

export const BACKEND_ORIGIN = API_BASE_URL.startsWith('http')
  ? API_BASE_URL.replace(/\/api\/?$/, '')
  : '';

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || BACKEND_ORIGIN || window.location.origin;

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) {
    return url;
  }
  const normalized = url.startsWith('/') ? url : `/${url}`;
  return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${normalized}` : normalized;
}

export function buildStreamUrl(movieId, token) {
  const base = `${API_BASE_URL.replace(/\/$/, '')}/stream/${movieId}`;
  if (!token) return base;
  return `${base}?token=${encodeURIComponent(token)}`;
}

export function buildHlsUrl(movie, token) {
  if (movie?.hlsManifestUrl && /^https?:\/\//i.test(movie.hlsManifestUrl)) {
    return movie.hlsManifestUrl;
  }
  const base = `${API_BASE_URL.replace(/\/$/, '')}/hls/${movie._id}/manifest`;
  if (!token) return base;
  return `${base}?token=${encodeURIComponent(token)}`;
}

export function formatDuration(seconds = 0) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatTimecode(seconds = 0) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}
