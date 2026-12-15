// Recording completeness (M27.1): capture application resources with an
// explicit allowlist, size limits, secret detection, and symlink/path safety.
// Never captures .env files, credentials, tokens, or system files.
import { lstatSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep, extname, dirname } from 'node:path';
import { createHash } from 'node:crypto';

export const CAPTURE_SCHEMA = 'streetui-resource-capture/v1';

export const CODE_EXTENSIONS = Object.freeze(['.ts', '.tsx', '.js', '.jsx']);

/**
 * API scoring operates on code sources only. Complete capture also records
 * resources such as index.html; the production scorer's JSX heuristic treats
 * HTML closing tags in those files as JSX (a documented false positive), so
 * non-code resources are excluded from the API dimension and used only for
 * reconstruction.
 */
export function codeSources(sourceFiles) {
  return (sourceFiles ?? []).filter((file) => CODE_EXTENSIONS.includes(extname(file?.path ?? '').toLowerCase()));
}

export const TEXT_EXTENSIONS = Object.freeze(['.ts', '.tsx', '.js', '.jsx', '.css', '.scss', '.json', '.html', '.svg']);
export const BINARY_EXTENSIONS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2']);
export const EXCLUDED_DIRS = Object.freeze(['node_modules', 'dist', '.git', 'coverage', '.cache', '.turbo']);

export const LIMITS = Object.freeze({
  textFileBytes: 256 * 1024,
  binaryFileBytes: 64 * 1024,
  totalBytes: 2 * 1024 * 1024
});

const DENIED_NAME = [
  /^\.env/i,
  /\.(pem|key|p12|pfx|keystore|jks)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)/i,
  /^credentials/i,
  /\.log$/i,
  /\.(crt|cer|der)$/i
];

// Deliberately conservative: any hit excludes the whole file and records only
// its path and reason, never the matching content.
const SECRET_CONTENT = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bsk-[A-Za-z0-9_-]{10,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./,
  /(?:password|passwd|secret|api[-_]?key|access[-_]?token|auth[-_]?token)\s*[:=]\s*['"][^'"]{8,}['"]/i
];

function toPosix(path) {
  return path.split(sep).join('/');
}

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function deniedName(name) {
  return DENIED_NAME.some((pattern) => pattern.test(name));
}

function containsSecret(text) {
  return SECRET_CONTENT.some((pattern) => pattern.test(text));
}

/**
 * Walk `projectRoot` and capture allowlisted resources.
 * Returns { schema, allowlist, limits, files, excluded }.
 */
export function captureResources(projectRoot) {
  const files = [];
  const excluded = [];
  let totalBytes = 0;

  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = toPosix(relative(projectRoot, full));
      // lstat never follows links: symlinks are excluded outright.
      const stats = lstatSync(full);
      if (stats.isSymbolicLink()) { excluded.push({ path: rel, reason: 'symlink' }); continue; }
      if (stats.isDirectory()) { if (!EXCLUDED_DIRS.includes(name)) walk(full); continue; }
      if (!stats.isFile()) { excluded.push({ path: rel, reason: 'not-a-regular-file' }); continue; }
      if (deniedName(name)) { excluded.push({ path: rel, reason: 'denied-name' }); continue; }
      const extension = extname(name).toLowerCase();
      const isText = TEXT_EXTENSIONS.includes(extension);
      const isBinary = BINARY_EXTENSIONS.includes(extension);
      if (!isText && !isBinary) { excluded.push({ path: rel, reason: 'extension-not-allowlisted' }); continue; }
      const cap = isText ? LIMITS.textFileBytes : LIMITS.binaryFileBytes;
      if (stats.size > cap) { excluded.push({ path: rel, reason: `exceeds-size-limit:${cap}` }); continue; }
      if (totalBytes + stats.size > LIMITS.totalBytes) { excluded.push({ path: rel, reason: 'exceeds-total-size-limit' }); continue; }
      const raw = readFileSync(full);
      const text = raw.toString('utf8');
      if (containsSecret(text)) { excluded.push({ path: rel, reason: 'secret-detected' }); continue; }
      totalBytes += stats.size;
      files.push({
        path: rel,
        content: isText ? text : raw.toString('base64'),
        encoding: isText ? 'utf8' : 'base64',
        kind: isText ? 'text' : 'static-asset',
        size: stats.size,
        sha256: sha256(raw)
      });
    }
  };
  walk(projectRoot);

  return {
    schema: CAPTURE_SCHEMA,
    allowlist: { text: [...TEXT_EXTENSIONS], binary: [...BINARY_EXTENSIONS] },
    limits: { ...LIMITS },
    files,
    excluded
  };
}

/** Default reconstruction path guard: relative, no traversal, POSIX-normalized. */
export function defaultSanitizePath(recordedPath) {
  const normalized = String(recordedPath ?? '').replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) throw new Error(`unsafe path: ${recordedPath}`);
  const parts = normalized.split('/');
  if (parts.some((part) => part === '..')) throw new Error(`unsafe path: ${recordedPath}`);
  const cleaned = parts.filter((part) => part && part !== '.').join('/');
  if (!cleaned) throw new Error(`unsafe path: ${recordedPath}`);
  return cleaned;
}

/**
 * Write captured resources into a project directory. Re-enforces the same
 * limits, rejects unsafe paths, and verifies sha256 when present.
 * Returns { restored, skipped }.
 */
export function restoreResources(targetDir, entries, { sanitizePath = defaultSanitizePath } = {}) {
  const restored = [];
  const skipped = [];
  let totalBytes = 0;
  for (const entry of entries ?? []) {
    const encoding = entry.encoding === 'base64' ? 'base64' : 'utf8';
    const buffer = Buffer.from(String(entry.content ?? ''), encoding);
    const extension = extname(entry.path ?? '').toLowerCase();
    const isText = TEXT_EXTENSIONS.includes(extension);
    const cap = isText ? LIMITS.textFileBytes : LIMITS.binaryFileBytes;
    if (buffer.length > cap) { skipped.push({ path: entry.path, reason: 'exceeds-size-limit' }); continue; }
    if (totalBytes + buffer.length > LIMITS.totalBytes) { skipped.push({ path: entry.path, reason: 'exceeds-total-size-limit' }); continue; }
    if (entry.sha256) {
      const actual = sha256(buffer);
      if (actual !== entry.sha256) { skipped.push({ path: entry.path, reason: 'sha256-mismatch' }); continue; }
    }
    let safe;
    try {
      safe = sanitizePath(entry.path);
    } catch {
      skipped.push({ path: entry.path, reason: 'unsafe-path' });
      continue;
    }
    const destination = join(targetDir, safe);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, buffer);
    totalBytes += buffer.length;
    restored.push(safe);
  }
  return { restored, skipped };
}

export function verifyEntryHash(entry) {
  if (!entry?.sha256) return { verified: false, reason: 'no-hash-recorded' };
  const encoding = entry.encoding === 'base64' ? 'base64' : 'utf8';
  const buffer = Buffer.from(String(entry.content ?? ''), encoding);
  return sha256(buffer) === entry.sha256 ? { verified: true } : { verified: false, reason: 'sha256-mismatch' };
}
