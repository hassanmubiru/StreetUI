import { createHash } from 'node:crypto';

/** Return the base64-encoded SHA-512 digest for a buffer or string. */
export function sha512Base64(contents) {
  return createHash('sha512').update(contents).digest('base64');
}

/** Return the npm SRI representation for a tarball's contents. */
export function tarballIntegrity(contents) {
  return `sha512-${sha512Base64(contents)}`;
}

/** Normalize an npm integrity value to its base64 digest, or null when absent. */
export function integrityDigest(integrity) {
  if (typeof integrity !== 'string' || integrity.length === 0) return null;
  return integrity.startsWith('sha512-') ? integrity.slice('sha512-'.length) : integrity;
}

/** Compare two integrity values independently of the `sha512-` prefix. */
export function integrityMatches(left, right) {
  const a = integrityDigest(left);
  const b = integrityDigest(right);
  return a !== null && b !== null && a === b;
}
