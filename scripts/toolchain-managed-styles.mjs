/**
 * StreetUI M18 C1 — renderer-managed stylesheet verification in a real browser.
 *
 *   node scripts/toolchain-managed-styles.mjs [--engine|--engines chromium,firefox,webkit]
 *                                             [--mode dev|prod|both]
 *
 * Scaffolds the real SSR template, replaces its app with one that declares design
 * tokens + a token-referencing style, then drives a real browser to prove:
 *
 *   - the server HTML already carries exactly one <style data-streetui-css>;
 *   - a client mount/hydrate installs or adopts exactly one managed block;
 *   - a token-derived declaration actually resolves (computed style), so the CSS
 *     is not merely present but effective;
 *   - flipping data-theme re-points the token variables with no re-render;
 *   - hydration produces no duplicate block and no console errors.
 *
 * A missing browser binary is recorded as BLOCKED (never a fabricated pass) and
 * the process exit code comes from scripts/lib/harness-status.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  assertNoUnknownSelectionFlags,
  cachedEngineExecutable,
  enginesFromArgv,
  launchBrowser,
  modesFromArgv,
  resolveBrowserType,
} from './lib/browser-engines.mjs';
import { startServerFixture } from './lib/dev-server-fixture.mjs';
import { applyExitCode, summarizeReports } from './lib/harness-status.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

assertNoUnknownSelectionFlags();
const engines = enginesFromArgv(undefined, ['chromium']);
const modes = modesFromArgv();

const resultsDir = path.join(repo, 'benchmarks', 'results', 'toolchain');
fs.mkdirSync(resultsDir, { recursive: true });

const SCHEMA = 'streetui-managed-styles/v1';

const LIGHT_BG = '#102030';
const DARK_BG = '#f0e0d0';
const LIGHT_BG_RGB = 'rgb(16, 32, 48)';
const DARK_BG_RGB = 'rgb(240, 224, 208)';

const APP_SOURCE = `/**
 * M18 C1 fixture — design tokens + a token-referencing style.
 * The light/dark pair proves the managed stylesheet both declares the custom
 * properties and re-points them under [data-theme="dark"].
 */
import { streetui, type PageDSL } from '@streetui/dsl';
import { compile, type CompiledApplication } from '@streetui/compiler';
import { createThemeTokens, style } from '@streetui/core';

const theme = createThemeTokens({
  light: { panel: { bg: '${LIGHT_BG}', fg: '#ffffff' } },
  dark: { panel: { bg: '${DARK_BG}', fg: '#000000' } },
});

const panelClass = style({
  background: theme.ref.panel.bg,
  color: theme.ref.panel.fg,
  padding: '12px',
});

export function buildApp(page: PageDSL): void {
  page.section('panel', (section) => {
    section.text('Token panel', { id: 'panel-text' });
  }, { id: 'panel', class: panelClass });
}

export function compileApp(): CompiledApplication {
  const app = streetui.app({ name: 'managed-styles-fixture' });
  app.page('home', (page) => buildApp(page));
  return compile(app);
}
`;

const SERVER_SOURCE = `/**
 * M18 C1 fixture server.
 *
 *   /       — SSR markup PLUS the managed stylesheet in <head> (hydrate path).
 *   /bare   — an empty #app and NO stylesheet at all (client-only mount path).
 *
 * The bare route is what actually exercises C1: the server ships no token CSS,
 * so the only way token-derived styling can work is the renderer installing the
 * managed block on mount.
 */
import { renderToString, renderStyles } from '@streetui/renderer';
import { compileApp } from './app.js';

export function render(request) {
  const url = typeof request?.url === 'string' ? request.url : '/';
  const bare = url.split('?')[0].replace(/\\/+$/, '') === '/bare';
  if (bare) {
    const html = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8" />',
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      '<title>M18 managed styles (bare)</title>',
      '</head>',
      '<body>',
      '<div id="app"></div>',
      '</body>',
      '</html>',
    ].join('\\n');
    return { html };
  }
  const body = renderToString(compileApp());
  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>M18 managed styles</title>',
    renderStyles(),
    '</head>',
    '<body>',
    \`<div id="app">\${body}</div>\`,
    '</body>',
    '</html>',
  ].join('\\n');
  return { html };
}
`;

/**
 * Install the workspace packages as real copies (manifest + `dist`) rather than
 * symlinks.
 *
 * The `styleRegistry` is a module-level singleton, so correctness depends on
 * every package resolving the *same* `@streetui/core` module instance. With
 * symlinks the app's `@streetui/core` and the renderer's resolve to two distinct
 * string paths, and the SSR cache emits two copies — two registries, so the
 * server stylesheet silently misses the app's rules. Copying gives the single
 * physical module a real install has.
 */
async function wireDependencies(projectRoot) {
  const { cp, mkdir, readFile, symlink, writeFile } = await import('node:fs/promises');
  const scoped = path.join(projectRoot, 'node_modules', '@streetui');
  await mkdir(scoped, { recursive: true });
  const pkgs = [
    'compiler', 'dom', 'dsl', 'renderer', 'state', 'core', 'graph',
    'runtime', 'events', 'scheduler', 'cli',
  ];
  for (const pkg of pkgs) {
    const from = path.join(repo, 'packages', pkg);
    const to = path.join(scoped, pkg);
    await mkdir(to, { recursive: true });
    const manifest = JSON.parse(await readFile(path.join(from, 'package.json'), 'utf8'));
    // Drop dev-only manifest fields so the copy is a plain installed package.
    const installed = {
      name: manifest.name,
      version: manifest.version,
      type: manifest.type,
      main: manifest.main,
      module: manifest.module,
      types: manifest.types,
      exports: manifest.exports,
    };
    await writeFile(path.join(to, 'package.json'), `${JSON.stringify(installed, null, 2)}\n`, 'utf8');
    await cp(path.join(from, 'dist'), path.join(to, 'dist'), { recursive: true });
  }
  // The CLI needs `typescript` to transpile streetui.config.ts. It is not a
  // registry-instance concern, so a symlink to the workspace copy is fine.
  await mkdir(path.join(projectRoot, 'node_modules'), { recursive: true });
  await symlink(
    path.join(repo, 'node_modules', 'typescript'),
    path.join(projectRoot, 'node_modules', 'typescript'),
    'dir',
  );
}

/** Write the token-consuming app over the freshly scaffolded template. */
async function writeFixture(projectRoot) {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path.join(projectRoot, 'src', 'app.ts'), APP_SOURCE, 'utf8');
  await writeFile(path.join(projectRoot, 'src', 'server.ts'), SERVER_SOURCE, 'utf8');

  // The template browser entry hydrates the server HTML. Point it at the new
  // compileApp signature (no state argument in this fixture). On the bare route
  // there is no server markup, so it MOUNTS instead — the C1 client-only path.
  const main = `import { createRenderer } from '@streetui/renderer';
import { BrowserDOMAdapter } from '@streetui/dom';
import { compileApp } from './app.js';

if (typeof document !== 'undefined') {
  const boot = () => {
    const app = document.getElementById('app');
    if (app === null) return;
    const renderer = createRenderer({ domAdapter: new BrowserDOMAdapter() });
    // Server-shipped markup (anything inside #app) ⇒ hydrate; empty ⇒ mount.
    if (app.childNodes.length > 0) renderer.hydrate(compileApp(), app);
    else renderer.mount(compileApp(), app);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
`;
  await writeFile(path.join(projectRoot, 'src', 'main.ts'), main, 'utf8');
}

const MANAGED_SELECTOR = 'style[data-streetui-css]';

/** Read the panel's computed background, then again after a data-theme flip. */
async function themeFlipDetails(page) {
  const before = await page.evaluate(
    () => getComputedStyle(document.getElementById('panel')).backgroundColor,
  );
  const after = await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    return getComputedStyle(document.getElementById('panel')).backgroundColor;
  });
  return {
    ok: before === LIGHT_BG_RGB && after === DARK_BG_RGB,
    details: { before, after },
  };
}

/** Checks run purely against the server response, before any JS executes. */
async function serverHtmlChecks(baseUrl) {
  const res = await fetch(`${baseUrl}/`);
  const html = await res.text();
  const blocks = html.match(/<style data-streetui-css\b/g) ?? [];
  const bareRes = await fetch(`${baseUrl}/bare`);
  const bareHtml = await bareRes.text();
  const bareBlocks = bareHtml.match(/<style data-streetui-css\b/g) ?? [];
  const checks = {
    ssrStatusOk: {
      ok: res.status === 200 && bareRes.status === 200,
      details: { status: res.status, bareStatus: bareRes.status },
    },
    ssrSingleBlock: { ok: blocks.length === 1, details: { blocks: blocks.length } },
    ssrDeclaresTokens: {
      ok: html.includes('--panel-bg:' + LIGHT_BG) && html.includes('[data-theme="dark"]'),
      details: {
        hasLight: html.includes('--panel-bg:' + LIGHT_BG),
        hasDarkBand: html.includes('[data-theme="dark"]'),
      },
    },
    // The precondition for the client-only claim: the bare document really does
    // ship no stylesheet, so anything that works there was installed client-side.
    bareShipsNoSheet: {
      ok: bareBlocks.length === 0 && bareHtml.includes('<div id="app"></div>'),
      details: { blocks: bareBlocks.length, emptyApp: bareHtml.includes('<div id="app"></div>') },
    },
  };
  return checks;
}

function makePageChecks(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  const wrap = (fn) => async (url) => {
    try {
      const result = await Promise.race([
        fn(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('scenario timeout 60s')), 60000)),
      ]);
      return { ...result, errors: [...errors] };
    } catch (error) {
      return {
        ok: false,
        error: String((error && error.message) || error),
        errors: [...errors],
      };
    }
  };

  const settle = async () => {
    await page.waitForSelector('#panel', { timeout: 15000 });
    await page.waitForFunction(
      (selector) => document.querySelectorAll(selector).length === 1,
      MANAGED_SELECTOR,
      { timeout: 15000 },
    );
    // Give hydration a moment to finish installing/adopting before we sample.
    await new Promise((resolve) => setTimeout(resolve, 400));
  };

  return {
    // C1's primary claim: with NO server stylesheet and empty #app, a client
    // mount must install the managed block and the token CSS must take effect.
    clientOnlyMountInstallsSheet: wrap(async (url) => {
      const bareUrl = `${url.replace(/\/$/, '')}/bare`;
      await page.goto(bareUrl, { waitUntil: 'load' });
      // settle() waits for the panel AND exactly one managed block; on this
      // route neither can exist before the renderer's mount installs them.
      await settle();
      const info = await page.evaluate((selector) => {
        const sheets = [...document.querySelectorAll(selector)];
        const panel = document.getElementById('panel');
        return {
          sheetCount: sheets.length,
          parentTag: sheets[0]?.parentElement?.tagName ?? null,
          declaresTokens: (sheets[0]?.textContent ?? '').includes('--panel-bg:'),
          backgroundColor: panel === null ? null : getComputedStyle(panel).backgroundColor,
        };
      }, MANAGED_SELECTOR);
      return {
        ok:
          info.sheetCount === 1 &&
          info.parentTag === 'HEAD' &&
          info.declaresTokens &&
          info.backgroundColor === LIGHT_BG_RGB,
        details: { ...info, url: bareUrl },
      };
    }),

    mountInstallsSheet: wrap(async (url) => {
      await page.goto(url, { waitUntil: 'load' });
      await settle();
      const info = await page.evaluate((selector) => {
        const sheets = [...document.querySelectorAll(selector)];
        const panel = document.getElementById('panel');
        const text = sheets[0]?.textContent ?? '';
        return {
          sheetCount: sheets.length,
          parentTag: sheets[0]?.parentElement?.tagName ?? null,
          declaresTokens: text.includes('--panel-bg:'),
          declaresDark: text.includes('[data-theme="dark"]'),
          backgroundColor: panel === null ? null : getComputedStyle(panel).backgroundColor,
        };
      }, MANAGED_SELECTOR);
      return {
        ok:
          info.sheetCount === 1 &&
          info.parentTag === 'HEAD' &&
          info.declaresTokens &&
          info.declaresDark &&
          info.backgroundColor === LIGHT_BG_RGB,
        details: info,
      };
    }),

    hydrateDoesNotDuplicate: wrap(async (url) => {
      await page.goto(url, { waitUntil: 'load' });
      await settle();
      const before = await page.evaluate((selector) => document.querySelectorAll(selector).length, MANAGED_SELECTOR);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const after = await page.evaluate((selector) => document.querySelectorAll(selector).length, MANAGED_SELECTOR);
      return { ok: before === 1 && after === 1, details: { before, after } };
    }),

    themeFlipRepointsTokens: wrap(async (url) => {
      await page.goto(url, { waitUntil: 'load' });
      await settle();
      return themeFlipDetails(page);
    }),

    clientOnlyThemeFlipRepointsTokens: wrap(async (url) => {
      await page.goto(`${url.replace(/\/$/, '')}/bare`, { waitUntil: 'load' });
      await settle();
      return themeFlipDetails(page);
    }),

    consoleClean: wrap(async (url) => {
      await page.goto(url, { waitUntil: 'load' });
      await settle();
      return { ok: errors.length === 0, details: { errors: [...errors] } };
    }),
  };
}

function blockedReport(engine, mode, reason) {
  return {
    schema: SCHEMA,
    target: 'local-workspace',
    requestedEngine: engine,
    actualEngine: null,
    engine,
    requestedMode: mode,
    actualMode: null,
    mode,
    browserVersion: null,
    status: 'BLOCKED',
    reason,
    checks: {},
  };
}

async function runEngineMode(engine, mode, playwright) {
  const report = blockedReport(engine, mode, '');
  const browsers = resolveBrowserType(playwright, engine);
  let binary;
  try {
    binary = browsers.executablePath();
  } catch {
    binary = undefined;
  }
  if (binary === undefined || !fs.existsSync(binary)) binary = cachedEngineExecutable(engine);
  if (binary === undefined || !fs.existsSync(binary)) {
    report.reason = `No launchable ${engine} binary is available.`;
    return report;
  }

  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'streetui-managed-styles-'));
  let server;
  try {
    process.stderr.write(`[managed-styles] ${engine}/${mode}: scaffolding\n`);
    const cli = await import(path.join(repo, 'packages', 'cli', 'dist', 'index.js'));
    const noopLogger = { info() {}, success() {}, warn() {}, error() {}, plain() {} };
    const version = JSON.parse(
      fs.readFileSync(path.join(repo, 'packages', 'streetui', 'package.json'), 'utf8'),
    ).version;

    const projectRoot = path.join(base, 'app');
    await cli.createProject({
      targetDir: projectRoot,
      template: 'ssr',
      frameworkVersion: version,
      logger: noopLogger,
    });
    await wireDependencies(projectRoot);
    await writeFixture(projectRoot);

    const project = await cli.resolveProject(projectRoot, { requireEntry: true });
    server = await startServerFixture(repo, projectRoot, mode, noopLogger);
    report.actualMode = server.actualMode;
    process.stderr.write(`[managed-styles] ${engine}/${mode}: server ${server.url} (${server.actualMode})\n`);

    const checks = { ...(await serverHtmlChecks(server.url)) };

    let browser;
    try {
      browser = await launchBrowser(playwright, engine, { executablePath: binary });
    } catch (error) {
      const message = String((error && error.message) || error);
      if (/error while loading shared libraries|Host system is missing dependencies/i.test(message)) {
        report.status = 'BLOCKED';
        report.reason = `Host system is missing dependencies for ${engine}: ${
          message.split('\n').find((line) => line.includes('error while loading')) ?? message.split('\n')[0]
        }`;
        return report;
      }
      throw error;
    }

    report.actualEngine = browser.browserType().name();
    report.browserVersion = browser.version();
    try {
      const page = await Promise.race([
        browser.newPage(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('newPage timeout 30s')), 30000)),
      ]);
      const scenarios = makePageChecks(page);
      const pageChecks = {};
      for (const [name, run] of Object.entries(scenarios)) {
        pageChecks[name] = await run(`${server.url}/`);
      }
      report.checks = { ...checks, ...pageChecks };
      report.status = Object.values(report.checks).every((check) => check.ok) ? 'OK' : 'FAIL';
    } finally {
      await browser.close();
    }
    return report;
  } catch (error) {
    report.status = 'ERROR';
    report.reason = String((error && error.stack) || error);
    return report;
  } finally {
    try {
      await server?.stop();
    } catch {
      /* already stopped */
    }
    fs.rmSync(base, { recursive: true, force: true });
  }
}

let playwright = null;
try {
  playwright = await import('playwright');
} catch {
  playwright = null;
}

// The built CLI resolves its templates relative to the working directory.
process.chdir(path.join(repo, 'packages', 'cli'));

const reports = [];
if (playwright === null) {
  for (const engine of engines) {
    for (const mode of modes) reports.push(blockedReport(engine, mode, 'Playwright is not installed.'));
  }
} else {
  for (const engine of engines) {
    for (const mode of modes) reports.push(await runEngineMode(engine, mode, playwright));
  }
}

for (const report of reports) {
  const file = path.join(resultsDir, `managed-styles-${report.engine}-${report.mode}.json`);
  fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  const failing = Object.entries(report.checks ?? {})
    .filter(([, check]) => !check.ok)
    .map(([name]) => name);
  process.stdout.write(
    `managed-styles: ${report.engine}/${report.mode} → ${report.status}` +
      `${failing.length > 0 ? ` (failed: ${failing.join(', ')})` : ''} (${file})\n`,
  );
}

process.exitCode = applyExitCode(
  summarizeReports(reports, { requestedEngines: engines, requestedModes: modes }),
  process.stdout,
);
