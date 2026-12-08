export const DEFAULT_MAX_CHUNK_BYTES = 1024 * 1024; // 1 MB chunk window

/**
 * Parses an HTTP Range header against a known file size.
 * Supports:
 * - Normal closed range: bytes=0-1023
 * - Open-ended range:    bytes=1024-
 * - Suffix range:        bytes=-500
 *
 * Returns:
 * - { valid: true, start, end, chunkSize }
 * - { valid: false, reason }
 */
export function parseByteRange(rangeHeader, fileSize, maxChunkBytes = DEFAULT_MAX_CHUNK_BYTES) {
  if (!rangeHeader || typeof rangeHeader !== 'string') {
    return { valid: false, reason: 'Missing Range header' };
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { valid: false, reason: 'Empty or invalid media file' };
  }

  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) {
    return { valid: false, reason: 'Unsupported range unit; only bytes is supported' };
  }

  const spec = trimmed.slice(6).trim();
  if (!spec || spec.includes(',')) {
    return { valid: false, reason: 'Multi-range or empty range specifications are not supported' };
  }

  const dashIdx = spec.indexOf('-');
  if (dashIdx === -1) {
    return { valid: false, reason: 'Malformed byte range' };
  }

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  // Case 1: Suffix range "bytes=-500"
  if (startStr === '') {
    if (!/^\d+$/.test(endStr)) {
      return { valid: false, reason: 'Invalid suffix byte range' };
    }
    const suffixLength = Number(endStr);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { valid: false, reason: 'Suffix length must be positive' };
    }
    const boundedSuffix = Math.min(suffixLength, fileSize, maxChunkBytes);
    const start = Math.max(0, fileSize - Math.min(suffixLength, fileSize));
    const end = Math.min(fileSize - 1, start + boundedSuffix - 1);
    return {
      valid: true,
      start,
      end,
      chunkSize: end - start + 1,
    };
  }

  // Validate start integer
  if (!/^\d+$/.test(startStr)) {
    return { valid: false, reason: 'Invalid range start' };
  }
  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0 || start >= fileSize) {
    return { valid: false, reason: 'Requested range start is out of bounds' };
  }

  // Case 2: Open-ended range "bytes=1024-"
  if (endStr === '') {
    const end = Math.min(start + maxChunkBytes - 1, fileSize - 1);
    return {
      valid: true,
      start,
      end,
      chunkSize: end - start + 1,
    };
  }

  // Case 3: Explicit closed range "bytes=0-1023"
  if (!/^\d+$/.test(endStr)) {
    return { valid: false, reason: 'Invalid range end' };
  }
  const requestedEnd = Number(endStr);
  if (!Number.isSafeInteger(requestedEnd) || requestedEnd < start) {
    return { valid: false, reason: 'Range end must be greater than or equal to start' };
  }

  // Honor valid HTTP Range semantics while capping response chunk window at maxChunkBytes
  const clampedToFile = Math.min(requestedEnd, fileSize - 1);
  const end = Math.min(clampedToFile, start + maxChunkBytes - 1);

  return {
    valid: true,
    start,
    end,
    chunkSize: end - start + 1,
  };
}
