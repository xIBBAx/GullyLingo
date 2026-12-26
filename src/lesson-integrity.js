// Each entry is [exact byte length, base64 SHA-256 of the complete WAV].
// Only canonical lesson paths are eligible, including the leading "./".
import clips from './lesson-integrity.json' with { type: 'json' }

/** @param {string} path @returns {number} */
export function clipBytes(path) {
  return typeof path === 'string' && Object.hasOwn(clips, path) ? clips[path][0] : 0
}

/** @param {string} path @param {ArrayBuffer} bytes @returns {Promise<boolean>} */
export async function matchesLessonClip(path, bytes) {
  const size = clipBytes(path)
  try {
    if (!size || !(bytes instanceof ArrayBuffer) || bytes.byteLength !== size) return false
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
    return btoa(String.fromCharCode(...new Uint8Array(digest))) === clips[path][1]
  } catch {
    // Missing Web Crypto or an unreadable buffer cannot establish a cache hit.
    return false
  }
}
