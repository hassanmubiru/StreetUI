import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { captureResources, restoreResources, verifyEntryHash, CAPTURE_SCHEMA, LIMITS } from './capture.mjs';

const evalDir = dirname(fileURLToPath(import.meta.url));

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'capture-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

test('captures every allowlisted resource kind with hashes', (t) => {
  const root = fixture(t, {
    'src/app.ts': 'export const a = 1;\n',
    'src/app.tsx': 'export const b = 2;\n',
    'src/main.js': 'export const c = 3;\n',
    'src/legacy.jsx': 'export const d = 4;\n',
    'src/styles.css': '.x { color: red; }\n',
    'src/theme.scss': '$c: red;\n',
    'data/config.json': '{ "ok": true }\n',
    'public/page.html': '<div id="app"></div>\n',
    'public/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>\n',
    'public/pixel.png': Buffer.from([0x89, 0x50, 0x4e, 0x47])
  });
  const captured = captureResources(root);
  assert.equal(captured.schema, CAPTURE_SCHEMA);
  const paths = captured.files.map((file) => file.path).sort();
  assert.deepEqual(paths, ['data/config.json', 'public/icon.svg', 'public/page.html', 'public/pixel.png', 'src/app.ts', 'src/app.tsx', 'src/legacy.jsx', 'src/main.js', 'src/styles.css', 'src/theme.scss']);
  for (const file of captured.files) {
    assert.match(file.sha256, /^[0-9a-f]{64}$/);
    assert.equal(verifyEntryHash(file).verified, true);
  }
  const png = captured.files.find((file) => file.path === 'public/pixel.png');
  assert.equal(png.encoding, 'base64');
  assert.equal(png.kind, 'static-asset');
  const ts = captured.files.find((file) => file.path === 'src/app.ts');
  assert.equal(ts.encoding, 'utf8');
  assert.equal(ts.content, 'export const a = 1;\n');
});

test('excludes symlinks, denied names, and unknown extensions with reasons only', (t) => {
  const root = fixture(t, {
    'src/app.ts': 'export const a = 1;\n',
    '.env': 'TOKEN=abc\n',
    '.env.local': 'TOKEN=abc\n',
    'certs/server.pem': '-----BEGIN CERTIFICATE-----\n',
    'notes.txt': 'not allowlisted\n'
  });
  symlinkSync(join(root, 'src/app.ts'), join(root, 'src/link.ts'));
  const captured = captureResources(root);
  assert.deepEqual(captured.files.map((file) => file.path), ['src/app.ts']);
  const reasons = Object.fromEntries(captured.excluded.map((entry) => [entry.path, entry.reason]));
  assert.equal(reasons['src/link.ts'], 'symlink');
  assert.equal(reasons['.env'], 'denied-name');
  assert.equal(reasons['.env.local'], 'denied-name');
  assert.equal(reasons['certs/server.pem'], 'denied-name');
  assert.equal(reasons['notes.txt'], 'extension-not-allowlisted');
  // No excluded entry ever carries content.
  for (const entry of captured.excluded) assert.equal(entry.content, undefined);
});

test('secret content is excluded and never recorded', (t) => {
  const secret = '-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----\n';
  const root = fixture(t, {
    'src/ok.ts': 'export const a = 1;\n',
    'src/leak.ts': `const key = \`${secret}\`;\n`,
    'src/token.ts': `const gh = 'ghp_${'A'.repeat(36)}';\n`,
    'src/openai.ts': `const k = 'sk-${'b'.repeat(24)}';\n`
  });
  const captured = captureResources(root);
  assert.deepEqual(captured.files.map((file) => file.path), ['src/ok.ts']);
  const excluded = captured.excluded.map((entry) => entry.path).sort();
  assert.deepEqual(excluded, ['src/leak.ts', 'src/openai.ts', 'src/token.ts']);
  assert.ok(captured.excluded.every((entry) => entry.reason === 'secret-detected'));
  const serialized = JSON.stringify(captured);
  assert.ok(!serialized.includes('BEGIN RSA PRIVATE KEY'));
  assert.ok(!serialized.includes('ghp_'));
  assert.ok(!serialized.includes('sk-'));
});

test('size limits are enforced per file and in total', (t) => {
  const big = 'x'.repeat(LIMITS.textFileBytes + 1);
  const root = fixture(t, { 'src/big.ts': big, 'src/small.ts': 'export const a = 1;\n' });
  const captured = captureResources(root);
  assert.deepEqual(captured.files.map((file) => file.path), ['src/small.ts']);
  assert.equal(captured.excluded.find((entry) => entry.path === 'src/big.ts').reason, `exceeds-size-limit:${LIMITS.textFileBytes}`);
});

test('reconstruction restores text and binary resources exactly', (t) => {
  const root = fixture(t, {
    'src/app.ts': 'export const a = 1;\n',
    'public/pixel.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])
  });
  const captured = captureResources(root);
  const target = mkdtempSync(join(tmpdir(), 'capture-restore-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  const { restored, skipped } = restoreResources(target, captured.files);
  assert.deepEqual(skipped, []);
  assert.deepEqual(restored.sort(), ['public/pixel.png', 'src/app.ts']);
  assert.equal(readFileSync(join(target, 'src/app.ts'), 'utf8'), 'export const a = 1;\n');
  assert.deepEqual([...readFileSync(join(target, 'public/pixel.png'))], [0x89, 0x50, 0x4e, 0x47, 0x0d]);
});

test('reconstruction rejects unsafe paths and hash mismatches', (t) => {
  const target = mkdtempSync(join(tmpdir(), 'capture-unsafe-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  const entries = [
    { path: '../escape.ts', content: 'x', encoding: 'utf8' },
    { path: '/abs.ts', content: 'x', encoding: 'utf8' },
    { path: 'tampered.ts', content: 'changed', encoding: 'utf8', sha256: '0'.repeat(64) },
    { path: 'ok.ts', content: 'fine', encoding: 'utf8' }
  ];
  const { restored, skipped } = restoreResources(target, entries);
  assert.deepEqual(restored, ['ok.ts']);
  const reasons = Object.fromEntries(skipped.map((entry) => [entry.path, entry.reason]));
  assert.equal(reasons['../escape.ts'], 'unsafe-path');
  assert.equal(reasons['/abs.ts'], 'unsafe-path');
  assert.equal(reasons['tampered.ts'], 'sha256-mismatch');
  assert.ok(!existsSync(join(target, 'tampered.ts')));
});

test('a fixture self-hash is stable across checkout locations', () => {
  // Same content, different absolute dirs: the per-file hash covers content only.
  const a = mkdtempSync(join(tmpdir(), 'capture-a-'));
  const b = mkdtempSync(join(tmpdir(), 'capture-b-'));
  try {
    writeFileSync(join(a, 'app.ts'), 'export const x = 1;\n');
    writeFileSync(join(b, 'app.ts'), 'export const x = 1;\n');
    assert.equal(captureResources(a).files[0].sha256, captureResources(b).files[0].sha256);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test('codeSources keeps only code files for the API dimension', async () => {
  const { codeSources } = await import('./capture.mjs');
  const files = [
    { path: 'src/app.ts', content: 'a' },
    { path: 'src/app.tsx', content: 'b' },
    { path: 'src/main.js', content: 'c' },
    { path: 'src/legacy.jsx', content: 'd' },
    { path: 'index.html', content: '<html><head></head></html>' },
    { path: 'package.json', content: '{}' },
    { path: 'src/styles.css', content: '.x{}' }
  ];
  assert.deepEqual(codeSources(files).map((file) => file.path), ['src/app.ts', 'src/app.tsx', 'src/main.js', 'src/legacy.jsx']);
  assert.deepEqual(codeSources(undefined), []);
});

test('validity guard: template-identical complete captures are detected (M30)', async () => {
  const { sourceChanged } = await import('./harness.mjs');
  const { readFileSync } = await import('node:fs');
  const { join, dirname } = await import('node:path');
  const templateDir = join(dirname(new URL(import.meta.url).pathname), 'templates/streetui-eval-template');
  // Complete M27+ capture: code sources + non-code resources.
  const complete = ['src/app.ts', 'src/main.ts', 'src/server.ts'].map((name) => ({
    path: name,
    content: readFileSync(join(templateDir, name), 'utf8')
  }));
  complete.push(
    { path: 'index.html', content: readFileSync(join(templateDir, 'index.html'), 'utf8') },
    { path: 'package.json', content: readFileSync(join(templateDir, 'package.json'), 'utf8') }
  );
  assert.equal(sourceChanged(complete), false, 'untouched template must not count as modified');

  // M25-era capture shape: src-relative paths.
  const legacy = complete.filter((file) => /\.(ts|tsx|js|jsx)$/.test(file.path)).map((file) => ({ path: file.path.replace(/^src\//, ''), content: file.content }));
  assert.equal(sourceChanged(legacy), false, 'legacy path shape must also match');

  // One edited file flips the guard.
  const edited = complete.map((file) => file.path === 'src/app.ts' ? { ...file, content: `${file.content}\n// edited` } : file);
  assert.equal(sourceChanged(edited), true, 'a real edit must count as modified');
});
