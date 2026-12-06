#!/usr/bin/env node
/**
 * C5 packed-level proof: from an offline install of the real tarballs, a strict
 * NodeNext consumer imports `renderStyles` (plus the token surface) from the
 * `streetui/server` subpath. Nothing here touches the workspace — resolution and
 * types come from the packed artifacts only.
 */
import {
  mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync, cpSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Optional positional directory lets M19 prove the exact preserved candidate;
// the historical default keeps this check compatible with the release scripts.
const tarDir = process.argv[2] !== undefined
  ? resolve(process.argv[2])
  : resolve(ROOT, 'dist-tarballs');
const tarballs = readdirSync(tarDir).filter((f) => f.endsWith('.tgz')).map((f) => join(tarDir, f));
if (tarballs.length === 0) throw new Error('no tarballs; run scripts/pack-tarballs.mjs first');

const consumer = mkdtempSync(join(tmpdir(), 'streetui-c5-'));
writeFileSync(
  join(consumer, 'package.json'),
  JSON.stringify({ name: 'c5-consumer', private: true, version: '0.0.0', type: 'module' }, null, 2),
);
execFileSync('npm', ['install', '--offline', '--no-audit', '--no-fund', '--no-package-lock', ...tarballs], {
  cwd: consumer,
  stdio: 'inherit',
});

function findNodeTypes() {
  const candidates = [
    join(ROOT, 'node_modules', '@types', 'node'),
    join(ROOT, 'packages', 'cli', 'node_modules', '@types', 'node'),
    join(ROOT, 'packages', 'streetui', 'node_modules', '@types', 'node'),
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'package.json'))) return candidate;
  }
  const pnpmDir = join(ROOT, 'node_modules', '.pnpm');
  if (existsSync(pnpmDir)) {
    const match = readdirSync(pnpmDir).find((name) => name.startsWith('@types+node@'));
    if (match !== undefined) {
      const candidate = join(pnpmDir, match, 'node_modules', '@types', 'node');
      if (existsSync(join(candidate, 'package.json'))) return candidate;
    }
  }
  return undefined;
}

const nodeTypes = findNodeTypes();
if (nodeTypes === undefined) throw new Error('@types/node missing');
mkdirSync(join(consumer, 'node_modules', '@types'), { recursive: true });
cpSync(nodeTypes, join(consumer, 'node_modules', '@types', 'node'), { recursive: true });

const tsDir = join(consumer, 'ts');
mkdirSync(tsDir, { recursive: true });
writeFileSync(
  join(tsDir, 'consumer.ts'),
  [
    '// C5: the SSR styling surface must be reachable from the server entry.',
    "import { renderStyles, createThemeTokens, styleRegistry, tokens } from 'streetui/server';",
    "import type { RenderStylesOptions, ThemeTokens, TokenTree } from 'streetui/server';",
    '',
    '// The umbrella barrel restructure moved these 12 styling/diagnostic types from',
    "// the `export { type … }` list onto a value-export path in index.d.ts. They must",
    '// still be usable as types from the packed package, both with and without the',
    '// `import type` form (a consumer written before M18 uses the plain form).',
    "import type {",
    '  DeepPartial, DiagnosticContext, DiagnosticSink, ErrorReport, ErrorReportOptions,',
    '  StyleBand, ThemeTokenDef, TokenLeaf, TokenRefs,',
    "} from 'streetui';",
    "import { StyleBand as PlainStyleBand, TokenTree as PlainTokenTree } from 'streetui';",
    '',
    'const options: RenderStylesOptions = { registry: styleRegistry };',
    '',
    'const theme = createThemeTokens({',
    "  light: { panel: { bg: '#102030' } },",
    "  dark: { panel: { bg: '#f0e0d0' } },",
    '});',
    "const ref: string = theme.ref.panel.bg;",
    'const cssBlock: string = theme.css;',
    'const id: string = theme.id;',
    '',
    'const defaults: ThemeTokens<typeof tokens extends ThemeTokens<infer U> ? U : never> = tokens;',
    'const tree: TokenTree = { panel: { bg: "#102030" } };',
    'const css: string = renderStyles(options);',
    '',
    'const band: StyleBand = "tokens";',
    'const plainBand: PlainStyleBand = "base";',
    'const plainTree: PlainTokenTree = { panel: { bg: "#102030" } };',
    'const leaf: TokenLeaf = "red";',
    'const partial: DeepPartial<{ a: { b: string } }> = { a: { b: "x" } };',
    'const refs: TokenRefs<{ panel: { bg: string } }> = { panel: { bg: "var(--x)" } };',
    'const def: ThemeTokenDef<{ panel: { bg: string } }> = { light: { panel: { bg: "#fff" } } };',
    'const ctx: DiagnosticContext = { operation: "hydrate" };',
    'const sink: DiagnosticSink | undefined = undefined;',
    'const report: ErrorReport | undefined = undefined;',
    'const reportOpts: ErrorReportOptions = { includeStack: false };',
    '',
    'void ref;',
    'void cssBlock;',
    'void id;',
    'void defaults;',
    'void tree;',
    'void css;',
    'void band;',
    'void plainBand;',
    'void plainTree;',
    'void leaf;',
    'void partial;',
    'void refs;',
    'void def;',
    'void ctx;',
    'void sink;',
    'void report;',
    'void reportOpts;',
    '',
  ].join('\n'),
);
writeFileSync(
  join(tsDir, 'tsconfig.json'),
  `${JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        noEmit: true,
        skipLibCheck: false,
        noUncheckedIndexedAccess: true,
        exactOptionalPropertyTypes: true,
        types: ['node'],
      },
      include: ['consumer.ts'],
    },
    null,
    2,
  )}\n`,
);

execFileSync(join(ROOT, 'node_modules', '.bin', 'tsc'), ['--noEmit', '-p', join(tsDir, 'tsconfig.json')], {
  cwd: tsDir,
  stdio: 'inherit',
});
console.log('C5 PACKED PROOF OK — renderStyles/token surface resolves from streetui/server in a strict external install');
console.log('  + 12 styling/diagnostic symbols still usable as types from packed `streetui` (plain and `import type` forms)');
rmSync(consumer, { recursive: true, force: true });
