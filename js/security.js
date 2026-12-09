// Copyright 2026 HemalTharakaeEranga
// SPDX-License-Identifier: Apache-2.0
/**
 * Frontend security helpers:
 * - Magic-byte & dimension verified image upload guard (blocks SVG/polyglot XSS & decompression bombs)
 * - Safe DOM construction helpers (eliminates raw HTML string injection sinks)
 * - Size-bounded localStorage accessors for HMAC-signed Python save payloads
 */

export const SECURITY_LIMITS = Object.freeze({
  MAX_UPLOAD_BYTES: 8 * 1024 * 1024, // 8 MB
  MAX_IMAGE_DIMENSION: 4096,
  MIN_IMAGE_DIMENSION: 64,
  MAX_SAVE_CHARS: 4096,
  STORAGE_KEY: 'shadow_blade_signed_save_v1',
  ALLOWED_MIMES: Object.freeze(['image/png', 'image/jpeg', 'image/webp']),
});

/**
 * Create a DOM element safely using textContent rather than raw HTML markup.
 */
export function createEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== '') el.textContent = String(text);
  return el;
}

/**
 * Verify relative asset URL contains no protocol injection or parent traversal.
 */
export function isSafeRelativeAssetPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.length > 256) return false;
  if (path.includes('..') || path.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) {
    return false;
  }
  return /^(\.\/)?assets\/[a-zA-Z0-9_./-]+$/.test(path);
}

/**
 * Inspect actual binary magic header bytes to confirm PNG, JPEG, or WebP raster format.
 */
async function hasValidRasterMagicBytes(file) {
  const slice = file.slice(0, 12);
  const buf = await slice.arrayBuffer();
  const b = new Uint8Array(buf);
  if (b.length < 12) return false;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;

  // JPEG: FF D8 FF
  const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

  // WebP: "RIFF" .... "WEBP"
  const isWebp =
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;

  return isPng || isJpeg || isWebp;
}

/**
 * Safely validate and decode a user-selected raster sprite sheet into an HTMLImageElement.
 */
export async function validateAndDecodeImageUpload(file) {
  if (!file || typeof file !== 'object') {
    throw new Error('No file selected.');
  }
  if (!SECURITY_LIMITS.ALLOWED_MIMES.includes(file.type)) {
    throw new Error('Unsupported file format. Only PNG, JPEG, or WebP are allowed.');
  }
  if (file.size <= 0 || file.size > SECURITY_LIMITS.MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds maximum 8 MB security limit.');
  }
  const magicOk = await hasValidRasterMagicBytes(file);
  if (!magicOk) {
    throw new Error('File header does not match a valid PNG, JPEG, or WebP image.');
  }

  const blobUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const candidate = new Image();
      candidate.onload = () => resolve(candidate);
      candidate.onerror = () => reject(new Error('Failed to decode raster image.'));
      candidate.src = blobUrl;
    });

    if (
      img.naturalWidth < SECURITY_LIMITS.MIN_IMAGE_DIMENSION ||
      img.naturalHeight < SECURITY_LIMITS.MIN_IMAGE_DIMENSION ||
      img.naturalWidth > SECURITY_LIMITS.MAX_IMAGE_DIMENSION ||
      img.naturalHeight > SECURITY_LIMITS.MAX_IMAGE_DIMENSION
    ) {
      throw new Error('Image dimensions out of safe bounds (64px - 4096px).');
    }
    return img;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function safeLoadSave() {
  try {
    const raw = window.localStorage.getItem(SECURITY_LIMITS.STORAGE_KEY);
    if (typeof raw !== 'string' || raw.length > SECURITY_LIMITS.MAX_SAVE_CHARS) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function safeWriteSave(signedJson) {
  if (typeof signedJson !== 'string' || signedJson.length > SECURITY_LIMITS.MAX_SAVE_CHARS) {
    return;
  }
  try {
    window.localStorage.setItem(SECURITY_LIMITS.STORAGE_KEY, signedJson);
  } catch {
    // Ignore storage quota or private-mode restriction
  }
}
