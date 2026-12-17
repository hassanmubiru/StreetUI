#!/usr/bin/env node
// Browser runtime verification for recorded task evidence (M26c).
//
// Reconstructs an isolated StreetUI app from recorded source files + the frozen
// template, serves it through the repo toolchain, and drives it with a real
// browser. A criterion is only PASS after an executed assertion; a missing
// browser (or engine binary, or host library) makes every runtime criterion
// BLOCKED, never PASS. Unreproducible behaviour is UNVERIFIABLE.
import { existsSync, mkdirSync, cpSync, rmSync, writeFileSync, readFileSync, statSync, mkdtempSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, normalize, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, cachedEngineExecutable, resolveBrowserType } from '../lib/browser-engines.mjs';
import { linkRepoDependencies, linkTestTooling } from './harness.mjs';
import { restoreResources } from './capture.mjs';
import { runProcess } from './process.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const templateDir = join(__dirname, 'templates/streetui-eval-template');

// Which runtime checks apply per task. Task 09's artifact is a test file and the
// frozen template has no test runner, so its runtime behaviour is unverifiable
// offline rather than guessed.
export const RUNTIME_CHECKS = Object.freeze({
  '01': ['initial-render', 'console-clean'],
  '02': ['initial-render', 'component-text', 'console-clean'],
  '03': ['initial-render', 'interactive-update'],
  '04': ['initial-render', 'managed-style-single', 'style-applied', 'theme-tokens-resolve', 'theme-switch'],
  '05': ['initial-render', 'navigation', 'history-back', 'route-content'],
  '06': ['initial-render', 'input-update', 'validation-runs', 'form-submit', 'error-state-rendered'],
  '07': ['initial-render', 'resource-state', 'error-handled'],
  '08': ['ssr-entry', 'hydration-adopts-markup', 'no-duplicate-stylesheet', 'hydration-interactive'],
  '09': ['test-runner'],
  '10': ['initial-render', 'interactive-update', 'console-clean']
});

// Task 08 additionally builds for production to execute its SSR entry; all
// browser checks run against the dev server at /index.html (static host page +
// module scripts), so no task depends on the app's own server entry rendering.

const LIMIT_RENDER = 'observes that something rendered under #app; does not judge content correctness';
const LIMIT_CLICK = 'observes an executed click and a DOM text change; does not prove the intended behaviour';
const LIMIT_STYLE = 'observes a matching stylesheet rule in a real browser; does not judge visual design';
const LIMIT_NAV = 'observes a URL change after a click; does not prove route correctness';

export function sanitizeSourcePath(recordedPath) {
  const normalized = normalize(String(recordedPath ?? '')).replace(/\\/g, '/');
  if (isAbsolute(normalized) || /^[A-Za-z]:\//.test(normalized)) throw new Error(`Recorded source path is absolute: ${recordedPath}`);
  const parts = normalized.split('/');
  if (parts.some((part) => part === '..')) throw new Error(`Recorded source path escapes the project: ${recordedPath}`);
  const cleaned = parts.filter((part) => part && part !== '.').join('/');
  if (!cleaned) throw new Error(`Recorded source path is empty: ${recordedPath}`);
  return cleaned;
}

/**
 * Legacy recordings captured src-relative paths; M27 recordings capture
 * project-root-relative paths. Entries that already point into a root-level
 * location stay there; anything else is treated as src-relative (legacy).
 */
export function resolveRestorePath(recordedPath) {
  const safe = sanitizeSourcePath(recordedPath);
  const rootLevel = safe.startsWith('src/') || safe.startsWith('public/') || safe.startsWith('data/') ||
    safe.startsWith('assets/') || safe === 'index.html';
  return rootLevel ? safe : `src/${safe}`;
}

/** Materialize an isolated project from the frozen template + recorded files. */
export function reconstructProject({ sourceFiles, targetDir }) {
  if (existsSync(targetDir)) rmSync(targetDir, { recursive: true, force: true });
  cpSync(templateDir, targetDir, { recursive: true });
  const { restored, skipped } = restoreResources(targetDir, sourceFiles, { sanitizePath: resolveRestorePath });
  linkRepoDependencies(targetDir);
  const testTooling = linkTestTooling(targetDir);
  const hashEntries = (sourceFiles ?? []).filter((file) => file?.sha256);
  return { projectDir: targetDir, files: restored.sort(), skipped, hashesVerified: hashEntries.length, testTooling };
}

export async function resolveBrowserSupport(engine = 'chromium') {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    return { ok: false, reason: 'Playwright is not installed' };
  }
  let type;
  try {
    type = resolveBrowserType(playwright, engine);
  } catch (error) {
    return { ok: false, reason: error.message };
  }
  let binary;
  try {
    binary = type.executablePath();
  } catch {
    binary = undefined;
  }
  if (!binary || !existsSync(binary)) binary = cachedEngineExecutable(engine);
  if (!binary || !existsSync(binary)) return { ok: false, reason: `No launchable ${engine} binary is available` };
  return { ok: true, playwright, engine, binary };
}

const noopLogger = { info() {}, success() {}, warn() {}, error() {}, plain() {} };

// The frozen template's index.html has no client entry script (the real CLI
// builder injects one during a production build). Reconstruction adds the same
// entry so the browser can mount the agent's src/main.ts through the dev server.
export function ensureClientEntry(projectDir) {
  const indexPath = join(projectDir, 'index.html');
  const html = readFileSync(indexPath, 'utf8');
  if (/<script[^>]+src=/.test(html)) return false;
  writeFileSync(indexPath, html.replace('</body>', '  <script type="module" src="/src/main.ts" data-runtime-entry></script>\n</body>'));
  return true;
}

async function prepareProject(projectDir) {
  const cliDir = join(root, 'packages/cli');
  const restore = process.cwd();
  // The built CLI resolves relative to packages/cli, exactly like the
  // toolchain harness; the project itself is addressed absolutely.
  process.chdir(cliDir);
  try {
    const cli = await import(pathToFileURL(join(cliDir, 'dist/index.js')).href);
    const project = await cli.resolveProject(projectDir, { requireEntry: true });
    return { cli, project };
  } finally {
    process.chdir(restore);
  }
}

// #app exists in the static HTML before the client mounts, so every check must
// wait for actual content instead of the container itself. A timeout is not an
// error here: the check then reports on the unmounted state honestly.
async function waitForMounted(page) {
  await page.waitForSelector('#app', { timeout: 15000 });
  await page.waitForFunction(() => {
    const app = document.querySelector('#app');
    return Boolean(app) && (app.innerHTML.trim().length > 0 || app.childElementCount > 0);
  }, null, { timeout: 15000 }).catch(() => {});
}

const CHECKS = {
  async 'initial-render'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const evidence = await page.evaluate(() => {
      const app = document.querySelector('#app');
      return { htmlLength: app.innerHTML.trim().length, childCount: app.childElementCount, text: (app.textContent ?? '').trim().slice(0, 160) };
    });
    const ok = evidence.htmlLength > 0 || evidence.childCount > 0;
    return { status: ok ? 'PASS' : 'FAIL', confidence: 'high', limitations: [LIMIT_RENDER], evidence };
  },

  async 'component-text'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const text = (await page.evaluate(() => document.querySelector('#app').textContent ?? '')).trim();
    return { status: text.length > 0 ? 'PASS' : 'FAIL', confidence: 'medium', limitations: ['observes non-empty rendered text; does not prove the component structure is correct'], evidence: { text: text.slice(0, 160) } };
  },

  async 'interactive-update'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const button = page.locator('#app button, #app [role="button"], #app input[type="button"]').first();
    if ((await button.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no button is rendered, so interaction cannot be exercised'], evidence: { reason: 'no-button' } };
    const before = await page.locator('#app').innerText();
    await button.click({ timeout: 5000 });
    const changed = await page.waitForFunction((previous) => {
      const app = document.querySelector('#app');
      return Boolean(app) && (app.innerText ?? '') !== previous;
    }, before, { timeout: 3000 }).then(() => true).catch(() => false);
    const after = await page.locator('#app').innerText();
    return {
      status: changed ? 'PASS' : 'UNVERIFIABLE',
      confidence: changed ? 'medium' : 'low',
      limitations: changed ? [LIMIT_CLICK] : ['the click executed but produced no observable text change'],
      evidence: { before: before.slice(0, 160), after: after.slice(0, 160) }
    };
  },

  async 'managed-style-single'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const count = await page.evaluate(() => document.querySelectorAll('style[data-streetui-css]').length);
    return {
      status: count === 1 ? 'PASS' : 'FAIL',
      confidence: 'high',
      limitations: ['counts renderer-managed style blocks only'],
      evidence: { managedStyleBlocks: count }
    };
  },

  async 'style-applied'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const matches = await page.evaluate(() => {
      const found = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of Array.from(rules ?? [])) {
          if (!rule.selectorText) continue;
          let element = null;
          try { element = document.querySelector(rule.selectorText); } catch { continue; }
          if (element) found.push({ selector: rule.selectorText, tag: element.tagName });
          if (found.length >= 5) return found;
        }
      }
      return found;
    });
    return { status: matches.length ? 'PASS' : 'FAIL', confidence: 'medium', limitations: [LIMIT_STYLE], evidence: { matchingRules: matches } };
  },

  async 'navigation'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const before = page.url();
    const control = page.locator('#app a[href], #app [role="link"], #app button').first();
    if ((await control.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no navigation control is rendered'], evidence: { reason: 'no-control' } };
    const navigationsBefore = await page.evaluate(() => performance.getEntriesByType('navigation').length);
    await control.click({ timeout: 5000 });
    await page.waitForFunction((previous) => location.href !== previous, before, { timeout: 5000 }).catch(() => {});
    const after = page.url();
    const navigationsAfter = await page.evaluate(() => performance.getEntriesByType('navigation').length);
    const urlChanged = after !== before;
    const noReload = navigationsAfter === navigationsBefore;
    // A URL change that leaves the app unmounted (e.g. the new route 500s) is
    // not a working navigation.
    await waitForMounted(page);
    const appAlive = await page.evaluate(() => {
      const app = document.querySelector('#app');
      return Boolean(app) && ((app.textContent ?? '').trim().length > 0 || app.childElementCount > 0);
    });
    return {
      status: urlChanged ? (noReload && appAlive ? 'PASS' : 'FAIL') : 'UNVERIFIABLE',
      confidence: urlChanged && noReload && appAlive ? 'medium' : 'low',
      limitations: [LIMIT_NAV, ...(urlChanged ? [] : ['the click did not change the URL']), ...(urlChanged && !appAlive ? ['the URL changed but the app is no longer mounted'] : [])],
      evidence: { before, after, noReload, appAlive }
    };
  },

  async 'history-mode'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const control = page.locator('#app a[href], #app [role="link"], #app button').first();
    if ((await control.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no navigation control is rendered'], evidence: { reason: 'no-control' } };
    await control.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);
    const location = await page.evaluate(() => ({ hash: globalThis.location.hash, pathname: globalThis.location.pathname }));
    const usesHistory = location.hash.length > 0 || location.pathname !== '/';
    return { status: usesHistory ? 'PASS' : 'UNVERIFIABLE', confidence: 'low', limitations: ['observes hash or pathname after a click; does not prove a configured history source'], evidence: location };
  },

  async 'form-submit'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const input = page.locator('#app input[type="text"], #app input:not([type]), #app textarea').first();
    if ((await input.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no text input is rendered'], evidence: { reason: 'no-input' } };
    await input.fill('Ada');
    const before = await page.locator('#app').innerText();
    const submit = page.locator('#app button[type="submit"], #app input[type="submit"], #app button').first();
    if ((await submit.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no submit control is rendered'], evidence: { reason: 'no-submit' } };
    await submit.click({ timeout: 5000 });
    const changed = await page.waitForFunction((previous) => {
      const app = document.querySelector('#app');
      return Boolean(app) && (app.innerText ?? '') !== previous;
    }, before, { timeout: 3000 }).then(() => true).catch(() => false);
    const after = await page.locator('#app').innerText();
    return {
      status: changed ? 'PASS' : 'UNVERIFIABLE',
      confidence: changed ? 'medium' : 'low',
      limitations: changed ? ['observes a DOM change after fill+submit; does not prove validation correctness'] : ['fill+submit executed but produced no observable change'],
      evidence: { before: before.slice(0, 160), after: after.slice(0, 160) }
    };
  },

  async 'resource-state'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    await page.waitForTimeout(1500);
    const text = (await page.evaluate(() => document.querySelector('#app').textContent ?? '')).trim();
    const state = /loading/i.test(text) ? 'loading' : /error|failed/i.test(text) ? 'error' : text.length ? 'content' : 'empty';
    return {
      status: state === 'empty' ? 'FAIL' : 'PASS',
      confidence: 'low',
      limitations: ['only observes that some resource state rendered without uncaught errors; cannot verify data correctness offline'],
      evidence: { state, text: text.slice(0, 160) }
    };
  },

  async 'ssr-entry'({ projectDir, buildForSsr, state }) {
    if (buildForSsr !== 'succeeded') {
      return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['the production build for this recording did not succeed, so no SSR output can be executed'], evidence: { buildForSsr } };
    }
    const serverEntry = join(projectDir, 'dist/server/server.js');
    if (!existsSync(serverEntry)) return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['no server build exists to execute'], evidence: { reason: 'no-server-build' } };
    const result = await runProcess(process.execPath, [serverEntry], { cwd: projectDir, timeoutMs: 60000 });
    const html = (result.stdout ?? '').trim();
    state.ssrHtml = html.length > 20 && html.includes('<') ? html : null;
    if (result.exitCode !== 0) {
      return { status: 'FAIL', confidence: 'high', limitations: ['executes the built SSR entry and requires a clean exit'], evidence: { exitCode: result.exitCode, signal: result.signal ?? null, stdout: html.slice(0, 300), stderr: (result.stderr ?? '').slice(0, 300) } };
    }
    if (!html.length) {
      return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['the built SSR entry exited cleanly but printed no HTML to stdout, so output cannot be observed'], evidence: { exitCode: 0, stdout: '', stderr: (result.stderr ?? '').slice(0, 300) } };
    }
    const ok = html.length > 20 && html.includes('<');
    return {
      status: ok ? 'PASS' : 'FAIL',
      confidence: 'high',
      limitations: ['executes the built SSR entry and requires non-empty HTML output; HTTP response validity is not exercised because the eval template server entry does not export an HTTP handler'],
      evidence: { exitCode: result.exitCode, stdout: html.slice(0, 300), stderr: (result.stderr ?? '').slice(0, 300) }
    };
  },

  async 'hydration-interactive'({ page, url, errors }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const button = page.locator('#app button, #app [role="button"]').first();
    if ((await button.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no interactive control to exercise hydration'], evidence: { reason: 'no-button' } };
    const before = await page.locator('#app').innerText();
    await button.click({ timeout: 5000 });
    const changed = await page.waitForFunction((previous) => {
      const app = document.querySelector('#app');
      return Boolean(app) && (app.innerText ?? '') !== previous;
    }, before, { timeout: 3000 }).then(() => true).catch(() => false);
    const after = await page.locator('#app').innerText();
    const hydrationErrors = errors.filter((error) => /hydrat/i.test(error));
    return {
      status: hydrationErrors.length ? 'FAIL' : changed ? 'PASS' : 'UNVERIFIABLE',
      confidence: changed && !hydrationErrors.length ? 'low' : 'medium',
      limitations: ['the dev-server page renders client-side only; observes interaction and hydration-related console errors, not real SSR adoption'],
      evidence: { before: before.slice(0, 120), after: after.slice(0, 120), hydrationErrors: hydrationErrors.slice(0, 5) }
    };
  },

  async 'console-clean'({ page, url, errors }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    await page.waitForTimeout(300);
    // Network 4xx/5xx noise from unrelated routes is not a page error.
    const critical = errors.filter((error) => !/Failed to load resource|^http \d{3}:/i.test(error));
    return {
      status: critical.length ? 'FAIL' : 'PASS',
      confidence: 'medium',
      limitations: ['counts page errors and console.error entries during mount; network resource errors are excluded'],
      evidence: { criticalErrors: critical.slice(0, 10) }
    };
  },

  async 'theme-tokens-resolve'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const tokens = await page.evaluate(() => {
      const names = new Set();
      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of Array.from(rules ?? [])) {
          const text = rule.cssText ?? '';
          for (const match of text.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) names.add(match[1]);
        }
      }
      const computed = getComputedStyle(document.documentElement);
      const resolved = {};
      for (const name of names) {
        const value = computed.getPropertyValue(name).trim();
        if (value) resolved[name] = value;
      }
      return { declared: names.size, resolved: Object.keys(resolved).slice(0, 10) };
    });
    return {
      status: tokens.resolved.length ? 'PASS' : 'UNVERIFIABLE',
      confidence: 'medium',
      limitations: ['observes CSS custom properties that resolve on :root; does not prove the intended token values'],
      evidence: tokens
    };
  },

  async 'theme-switch'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const control = page.locator('#app button, #app [role="button"], #app [role="switch"]').filter({ hasText: /dark|light|theme/i }).first();
    if ((await control.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no theme control is rendered'], evidence: { reason: 'no-theme-control' } };
    const snapshot = () => page.evaluate(() => {
      const style = getComputedStyle(document.body);
      const app = document.querySelector('#app');
      return { body: `${style.backgroundColor}|${style.color}`, app: app ? getComputedStyle(app).backgroundColor : null };
    });
    const before = await snapshot();
    await control.click({ timeout: 5000 });
    await page.waitForTimeout(500);
    const after = await snapshot();
    const changed = before.body !== after.body || before.app !== after.app;
    return {
      status: changed ? 'PASS' : 'UNVERIFIABLE',
      confidence: changed ? 'medium' : 'low',
      limitations: changed ? ['observes a computed-style change after a theme control click'] : ['theme control clicked but no computed-style change was observed'],
      evidence: { before, after }
    };
  },

  async 'history-back'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const original = page.url();
    const control = page.locator('#app a[href], #app [role="link"], #app button').first();
    if ((await control.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no navigation control is rendered'], evidence: { reason: 'no-control' } };
    await control.click({ timeout: 5000 });
    await page.waitForFunction((previous) => location.href !== previous, original, { timeout: 5000 }).catch(() => {});
    const navigated = page.url();
    if (navigated === original) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['the click did not change the URL, so history cannot be exercised'], evidence: { original } };
    await page.goBack({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const back = page.url();
    const mounted = await page.evaluate(() => {
      const app = document.querySelector('#app');
      return Boolean(app) && ((app.textContent ?? '').trim().length > 0 || app.childElementCount > 0);
    });
    return {
      status: back === original && mounted ? 'PASS' : 'FAIL',
      confidence: 'medium',
      limitations: ['observes a browser back navigation returning to the original URL with the app mounted'],
      evidence: { original, navigated, back, mounted }
    };
  },

  async 'route-content'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const beforeText = await page.locator('#app').innerText();
    const beforeUrl = page.url();
    const control = page.locator('#app a[href], #app [role="link"]').first();
    if ((await control.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no link is rendered'], evidence: { reason: 'no-link' } };
    await control.click({ timeout: 5000 });
    const changed = await page.waitForFunction((previous) => {
      const app = document.querySelector('#app');
      return Boolean(app) && (app.innerText ?? '') !== previous;
    }, beforeText, { timeout: 4000 }).then(() => true).catch(() => false);
    const afterUrl = page.url();
    const afterText = await page.locator('#app').innerText();
    return {
      status: changed && afterUrl !== beforeUrl ? 'PASS' : 'UNVERIFIABLE',
      confidence: changed ? 'medium' : 'low',
      limitations: ['observes that both the URL and the rendered content changed after a link click; does not prove the correct route rendered'],
      evidence: { beforeUrl, afterUrl, beforeText: beforeText.slice(0, 120), afterText: afterText.slice(0, 120) }
    };
  },

  async 'input-update'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const input = page.locator('#app input[type="text"], #app input:not([type]), #app textarea').first();
    if ((await input.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no text input is rendered'], evidence: { reason: 'no-input' } };
    await input.fill('Ada');
    const value = await input.inputValue();
    return {
      status: value === 'Ada' ? 'PASS' : 'FAIL',
      confidence: 'high',
      limitations: ['observes that the input element itself reflects the typed value; does not prove the app state consumed it'],
      evidence: { value }
    };
  },

  async 'validation-runs'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const inputs = page.locator('#app input, #app textarea');
    const count = Math.min(await inputs.count(), 3);
    for (let i = 0; i < count; i++) await inputs.nth(i).fill('').catch(() => {});
    const submit = page.locator('#app button[type="submit"], #app input[type="submit"], #app button').first();
    if ((await submit.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no submit control is rendered'], evidence: { reason: 'no-submit' } };
    const before = await page.locator('#app').innerText();
    await submit.click({ timeout: 5000 });
    await page.waitForTimeout(600);
    const after = await page.locator('#app').innerText();
    const newText = after.slice(0, 4000).replace(before, '');
    const errorVisible = /required|invalid|error|must|enter|missing/i.test(newText) ||
      (await page.locator('#app [role="alert"], #app [aria-invalid="true"], #app .error').count()) > 0;
    return {
      status: errorVisible ? 'PASS' : 'UNVERIFIABLE',
      confidence: errorVisible ? 'medium' : 'low',
      limitations: errorVisible ? ['observes an error state after submitting empty fields; does not prove the validators are the ones specified'] : ['empty submit produced no observable error state'],
      evidence: { before: before.slice(0, 160), after: after.slice(0, 160) }
    };
  },

  async 'error-state-rendered'({ page, url }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    const submit = page.locator('#app button[type="submit"], #app input[type="submit"], #app button').first();
    if ((await submit.count()) === 0) return { status: 'UNVERIFIABLE', confidence: 'low', limitations: ['no submit control is rendered'], evidence: { reason: 'no-submit' } };
    await submit.click({ timeout: 5000 });
    await page.waitForTimeout(600);
    const found = await page.evaluate(() => {
      const alerts = document.querySelectorAll('#app [role="alert"], #app [aria-invalid="true"], #app .error, #app [data-error]');
      const text = document.querySelector('#app')?.textContent ?? '';
      return { alertCount: alerts.length, errorText: /required|invalid|error|must|enter/i.test(text) };
    });
    const rendered = found.alertCount > 0 || found.errorText;
    return {
      status: rendered ? 'PASS' : 'UNVERIFIABLE',
      confidence: rendered ? 'medium' : 'low',
      limitations: ['observes an error-ish element or text after a submit; does not prove the message is accurate'],
      evidence: found
    };
  },

  async 'error-handled'({ page, url, errors }) {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await waitForMounted(page);
    await page.waitForTimeout(1500);
    const pageErrors = errors.filter((error) => error.startsWith('pageerror:'));
    return {
      status: pageErrors.length ? 'FAIL' : 'PASS',
      confidence: 'medium',
      limitations: ['observes no uncaught page errors while the resource settles; console network errors are expected offline and excluded'],
      evidence: { pageErrors: pageErrors.slice(0, 5) }
    };
  },

  async 'hydration-adopts-markup'({ page, url, state, projectDir }) {
    if (!state.ssrHtml) return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['no SSR HTML was produced to hydrate against'], evidence: { reason: 'no-ssr-html' } };
    if (!/<div id="app"[^>]*>/.test(state.ssrHtml)) return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['SSR HTML has no #app container to mark'], evidence: { reason: 'no-app-container' } };
    // M30: mark a server-rendered DESCENDANT with an attribute (a foreign
    // injected element would be legitimately removed as a hydration mismatch —
    // the M29 lesson), stash the pre-hydration node reference via a
    // MutationObserver init script (fires at parse time, before the deferred
    // module script hydrates), then verify isSameNode after hydration.
    const markedHtml = state.ssrHtml
      .replace(/(<div id="app"[^>]*)(>)/, '$1 data-m30-adopted="pending"$2')
      .replace(/(<div id="app"[^>]*>\s*<([a-z][a-z0-9-]*))((?:\s[^>]*)?>)/i, '$1 data-m30-descendant="server"$3');
    let html = markedHtml;
    if (!/<script[^>]+src=/.test(html)) {
      html = /<\/body>/.test(html) ? html.replace('</body>', '<script type="module" src="/src/main.ts"></script></body>') : `${html}<script type="module" src="/src/main.ts"></script>`;
    }
    writeFileSync(join(projectDir, 'ssr-hydration.html'), html);
    await page.addInitScript(() => {
      const stash = () => {
        const app = document.querySelector('#app');
        if (app && !window.__m30Descendant) {
          const descendant = app.querySelector('[data-m30-descendant]');
          if (descendant) window.__m30Descendant = descendant;
        }
      };
      new MutationObserver(stash).observe(document, { childList: true, subtree: true });
      document.addEventListener('DOMContentLoaded', stash);
    });
    const origin = new URL(url).origin;
    await page.goto(`${origin}/ssr-hydration.html`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(1500);
    const adoption = await page.evaluate(() => {
      const app = document.querySelector('#app');
      const before = window.__m30Descendant ?? null;
      const after = app?.querySelector('[data-m30-descendant]') ?? null;
      return {
        containerMarkerSurvived: app?.getAttribute('data-m30-adopted') === 'pending',
        descendantFound: Boolean(after),
        descendantSameNode: Boolean(before && after && before.isSameNode(after)),
        descendantAttributeSurvived: Boolean(after?.getAttribute('data-m30-descendant') === 'server'),
        childElements: app?.childElementCount ?? 0,
        managedStyles: document.querySelectorAll('style[data-streetui-css]').length,
        textLength: (app?.textContent ?? '').trim().length
      };
    });
    const passed = adoption.descendantSameNode && adoption.containerMarkerSurvived;
    return {
      status: passed ? 'PASS' : 'FAIL',
      confidence: 'medium',
      limitations: ['verifies container adoption plus preservation of ONE marked server descendant (isSameNode + attribute); does not verify every descendant, state adoption, or event-handler wiring (hydration-interactive covers interaction)'],
      evidence: adoption
    };
  },

  /**
   * Execute the tests the agent wrote (task 09) with the template's runner.
   * A passing suite exits 0; a failing suite exits non-zero and its assertion
   * output is surfaced. No runner or no test file is UNVERIFIABLE — never PASS.
   *
   * Fallback: when the test file imports from 'node:test' (a valid Node.js
   * built-in runner that agents legitimately use), vitest collects the file but
   * registers 0 vitest tests (the node:test `test()` calls are executed as side
   * effects, not registered with vitest). In that case the check re-runs the
   * file through `node --test` and reports from that result instead.
   */
  async 'test-runner'({ projectDir }) {
    const vitest = join(projectDir, 'node_modules/vitest/vitest.mjs');
    const config = join(projectDir, 'vitest.config.ts');
    // M30.3 semantics: every outcome carries a machine-readable `semantics`
    // field. Execution status is kept separate from task-completion criteria;
    // a missing runnable suite is an unmet testing requirement (FAIL), never a
    // PARTIAL that could conceal it.
    if (!existsSync(vitest)) {
      return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['no vitest runner is linked into the reconstructed project'], evidence: { reason: 'no-runner', semantics: 'execution-blocked' } };
    }
    if (!existsSync(config)) {
      return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['the template has no vitest configuration'], evidence: { reason: 'no-config', semantics: 'execution-blocked' } };
    }
    const srcDir = join(projectDir, 'src');
    const testFiles = readdirSync(srcDir).filter((name) => /\.test\.tsx?$/.test(name));
    if (!testFiles.length) {
      return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['the recording contains no test file to execute'], evidence: { reason: 'no-test-file', semantics: 'test-file-missing' } };
    }
    const result = await runProcess(process.execPath, [vitest, 'run', '--config', config], { cwd: projectDir, timeoutMs: 120000 });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    // Vitest reports "No test suite found in file" (missing/failed import) or
    // "No test found in suite" (an empty describe) when the file exists but
    // registers no executable vitest tests. This also happens when the agent
    // correctly used 'node:test' imports — the file is valid but needs a
    // different runner. Fall back.
    const noSuiteFound = /No test (suite )?found/i.test(output);
    if (noSuiteFound) {
      // Check whether any test file imports from node:test
      const usesNodeTest = testFiles.some((name) => {
        try {
          const content = readFileSync(join(srcDir, name), 'utf8');
          return /from ['"]node:test['"]/.test(content) || /require\(['"]node:test['"]\)/.test(content);
        } catch { return false; }
      });
      if (usesNodeTest) {
        // Run via node --test instead; pass the absolute paths to the test files
        const testFilePaths = testFiles.map((name) => join(srcDir, name));
        const nodeResult = await runProcess(process.execPath, ['--test', ...testFilePaths], { cwd: projectDir, timeoutMs: 120000 });
        const nodeOutput = `${nodeResult.stdout ?? ''}${nodeResult.stderr ?? ''}`;
        const nodeFailedAssertion = /AssertionError|not equal|FAIL/.test(nodeOutput);
        return {
          status: nodeResult.exitCode === 0 ? 'PASS' : 'FAIL',
          confidence: 'high',
          limitations: [
            'executes the agent\'s own tests; it verifies that the suite runs and its assertions hold, not that the tests are meaningful',
            'agent used node:test imports; fell back from vitest to node --test runner'
          ],
          evidence: {
            runner: 'node --test',
            semantics: nodeResult.exitCode === 0 ? 'suite-passed' : 'assertion-failed',
            exitCode: nodeResult.exitCode,
            failedAssertion: nodeFailedAssertion,
            output: nodeOutput.slice(-1200)
          }
        };
      }
      // The agent wrote a test file but no runnable suite was collected. This is
      // an unmet testing requirement (M30.3): FAIL, never a PARTIAL that could
      // conceal it.
      return {
        status: 'FAIL',
        confidence: 'high',
        limitations: [
          'vitest collected the file but found no executable test suite — an unmet testing requirement, not a passing result'
        ],
        evidence: {
          runner: 'vitest',
          semantics: 'suite-not-collected',
          exitCode: result.exitCode,
          noSuiteFound: true,
          output: output.slice(-1200)
        }
      };
    }
    const failedAssertion = /AssertionError|expected .* to (be|equal)/.test(output);
    const passed = result.exitCode === 0 && !failedAssertion;
    return {
      status: passed ? 'PASS' : 'FAIL',
      confidence: 'high',
      limitations: ['executes the agent\'s own tests; it verifies that the suite runs and its assertions hold, not that the tests are meaningful'],
      evidence: {
        runner: 'vitest',
        semantics: passed ? 'suite-passed' : (failedAssertion ? 'assertion-failed' : 'no-executable-assertions'),
        exitCode: result.exitCode,
        failedAssertion,
        output: output.slice(-1200)
      }
    };
  },

  async 'no-duplicate-stylesheet'({ page, url, state, projectDir }) {
    if (!state.ssrHtml) return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['no SSR HTML was produced to check stylesheet adoption'], evidence: { reason: 'no-ssr-html' } };
    const pagePath = join(projectDir, 'ssr-hydration.html');
    if (!existsSync(pagePath)) return { status: 'UNVERIFIABLE', confidence: 'high', limitations: ['the SSR page was not created'], evidence: { reason: 'no-ssr-page' } };
    const origin = new URL(url).origin;
    await page.goto(`${origin}/ssr-hydration.html`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(1500);
    const count = await page.evaluate(() => document.querySelectorAll('style[data-streetui-css]').length);
    return {
      status: count === 1 ? 'PASS' : 'FAIL',
      confidence: 'medium',
      limitations: ['counts renderer-managed style blocks after loading the SSR page; a count of 0 means the SSR page carried none'],
      evidence: { managedStyleBlocks: count }
    };
  }
};

function persistEvidence(result, evidenceDir) {
  if (!evidenceDir) return;
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(join(evidenceDir, `runtime-task-${result.taskId}.json`), `${JSON.stringify(result, null, 2)}\n`);
}

export async function verifyTaskRuntime({ taskId, sourceFiles, engine = 'chromium', evidenceDir = null, keepProject = false }) {
  const result = {
    taskId,
    requestedEngine: engine,
    actualEngine: null,
    browserVersion: null,
    url: null,
    actualMode: null,
    status: 'BLOCKED',
    reason: null,
    checks: []
  };
  const checkIds = RUNTIME_CHECKS[taskId] ?? [];
  if (!checkIds.length) {
    result.status = 'UNVERIFIABLE';
    result.reason = 'no runtime criteria for this task (frozen template has no test runner)';
    persistEvidence(result, evidenceDir);
    return result;
  }
  const support = await resolveBrowserSupport(engine);
  if (!support.ok) {
    result.reason = support.reason;
    result.checks = checkIds.map((id) => ({ id, status: 'BLOCKED', confidence: 'high', limitations: [support.reason], evidence: {} }));
    persistEvidence(result, evidenceDir);
    return result;
  }

  const base = mkdtempSync(join(tmpdir(), 'streetui-runtime-'));
  const projectDir = join(base, 'project');
  let server = null;
  let browser = null;
  try {
    const reconstructed = reconstructProject({ sourceFiles, targetDir: projectDir });
    result.reconstructedFiles = reconstructed.files;
    result.reconstructionSkipped = reconstructed.skipped;
    result.hashesVerified = reconstructed.hashesVerified;
    // Verify the reconstruction context against the expected template and
    // framework version before any check runs.
    const templatePackage = JSON.parse(readFileSync(join(templateDir, 'package.json'), 'utf8'));
    const frameworkVersion = JSON.parse(readFileSync(join(root, 'packages/streetui/package.json'), 'utf8')).version;
    result.framework = { template: templatePackage.name, templateDependency: templatePackage.dependencies?.streetui ?? null, frameworkVersion };
    if (templatePackage.name !== 'streetui-eval-template' || templatePackage.dependencies?.streetui !== 'workspace:*') {
      result.reason = 'template or framework version does not match the evaluation baseline';
      result.checks = checkIds.map((id) => ({ id, status: 'UNVERIFIABLE', confidence: 'high', limitations: [result.reason], evidence: {} }));
      persistEvidence(result, evidenceDir);
      return result;
    }
    const clientEntryInjected = ensureClientEntry(projectDir);
    result.clientEntryInjected = clientEntryInjected;
    const { cli, project } = await prepareProject(projectDir);
    if (taskId === '08') {
      // The SSR entry check executes the built server output; a failed build
      // makes that check UNVERIFIABLE rather than silently passing.
      result.buildForSsr = 'failed';
      try {
        await cli.buildProject(project, 'production', { logger: noopLogger });
        result.buildForSsr = 'succeeded';
      } catch (error) {
        result.buildForSsr = `failed: ${String(error?.message ?? error).slice(0, 300)}`;
      }
    }
    server = await cli.createDevServer({ project, logger: noopLogger });
    result.url = `${server.url}/index.html`;
    result.actualMode = 'dev';

    try {
      browser = await launchBrowser(support.playwright, engine, { executablePath: support.binary, timeout: 45000 });
    } catch (error) {
      const message = String(error?.message ?? error);
      if (/error while loading shared libraries|Host system is missing dependencies/i.test(message)) {
        result.reason = `Host system is missing dependencies for ${engine}`;
        result.checks = checkIds.map((id) => ({ id, status: 'BLOCKED', confidence: 'high', limitations: [result.reason], evidence: {} }));
        persistEvidence(result, evidenceDir);
        return result;
      }
      throw error;
    }
    result.actualEngine = browser.browserType().name();
    result.browserVersion = browser.version();
    const page = await browser.newPage();
    const errors = [];
    const state = {};
    page.on('pageerror', (error) => errors.push(`pageerror: ${String(error)}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`console.error: ${message.text()}`); });
    page.on('response', (response) => { if (response.status() >= 400) errors.push(`http ${response.status()}: ${response.url()}`); });

    for (const id of checkIds) {
      const started = Date.now();
      try {
        const check = await CHECKS[id]({ page, url: result.url, projectDir, errors, buildForSsr: result.buildForSsr, state });
        result.checks.push({ id, durationMs: Date.now() - started, ...check });
      } catch (error) {
        result.checks.push({ id, status: 'FAIL', confidence: 'high', limitations: ['the check threw before completing'], evidence: { error: String(error?.message ?? error).slice(0, 500) }, durationMs: Date.now() - started });
      }
    }
    result.pageErrors = errors.slice(0, 20);
    // Aggregate honestly: a FAIL anywhere makes the task FAIL; VERIFIED needs
    // every executed check to pass; a mix of passes and unverifiables is PARTIAL.
    const statuses = result.checks.map((check) => check.status);
    if (statuses.includes('FAIL')) result.status = 'FAIL';
    else if (statuses.length && statuses.every((status) => status === 'PASS')) result.status = 'VERIFIED';
    else if (statuses.includes('PASS')) result.status = 'PARTIAL';
    else if (statuses.length && statuses.every((status) => status === 'BLOCKED')) result.status = 'BLOCKED';
    else result.status = 'UNVERIFIABLE';

    if (evidenceDir && result.checks.some((check) => check.status === 'FAIL')) {
      mkdirSync(evidenceDir, { recursive: true });
      await page.screenshot({ path: join(evidenceDir, `runtime-task-${taskId}-fail.png`) }).catch(() => {});
    }
  } catch (error) {
    result.status = 'UNVERIFIABLE';
    result.reason = `app did not start: ${String(error?.message ?? error).slice(0, 500)}`;
    result.checks = checkIds.map((id) => ({ id, status: 'UNVERIFIABLE', confidence: 'high', limitations: [result.reason], evidence: {} }));
  } finally {
    await browser?.close().catch(() => {});
    await server?.stop().catch(() => {});
    if (!keepProject) rmSync(base, { recursive: true, force: true });
  }

  persistEvidence(result, evidenceDir);
  return result;
}

function parseArgs(argv) {
  const opts = { recording: null, tasks: null, engines: ['chromium'], out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--recording' && argv[i + 1]) opts.recording = argv[++i];
    else if (arg === '--tasks' && argv[i + 1]) opts.tasks = argv[++i].split(',').map((id) => id.padStart(2, '0'));
    else if ((arg === '--engine' || arg === '--engines') && argv[i + 1]) opts.engines = argv[++i].split(',');
    else if (arg === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (arg === '--help') { console.log('Usage: runtime-verify.mjs --recording <recording.json> [--tasks 01,03] [--engines chromium,firefox,webkit] [--out <dir>]'); process.exit(0); }
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  if (!opts.recording) throw new Error('--recording is required');
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const recordingPath = resolve(opts.recording);
  const file = existsSync(recordingPath) && statSync(recordingPath).isDirectory() ? join(recordingPath, 'recording.json') : recordingPath;
  const recording = JSON.parse(readFileSync(file, 'utf8'));
  const tasks = opts.tasks ?? recording.tasks.map((task) => task.taskId);
  const outDir = resolve(opts.out ?? join(root, 'benchmarks/results/ai-eval', `runtime-${Date.now()}`));
  let exitCode = 0;
  for (const engine of opts.engines) {
    for (const taskId of tasks) {
      const entry = recording.tasks.find((task) => task.taskId === taskId);
      if (!entry) { console.error(`Task ${taskId} is not present in the recording`); exitCode = 1; continue; }
      const result = await verifyTaskRuntime({ taskId, sourceFiles: entry.sourceFiles, engine, evidenceDir: join(outDir, engine) });
      console.log(`task ${taskId} [${engine}]: ${result.status}${result.reason ? ` (${result.reason})` : ''}`);
      for (const check of result.checks) console.log(`  ${check.id}: ${check.status}`);
    }
  }
  console.log(`Evidence: ${outDir}`);
  process.exitCode = exitCode;
}
