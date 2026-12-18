/**
 * M31.1 reproduction fixtures — node-executable reproductions of the recorded
 * compile-but-fail-at-runtime misuses from the M26–M30 AI-eval evidence.
 *
 * Each test pins the CURRENT framework behavior (post-M29) for one audited
 * defect, quoting the runtime message the audit report cites. These fixtures
 * are reproduction evidence for `docs/reports/m31-1-dsl-api-misuse-audit.md`;
 * they are not behavioral regression tests of the framework and they pin
 * current (sometimes intentionally loud) behavior, not desired behavior.
 *
 * Run: node --test scripts/ai-eval/m31-fixtures/misuse-repro.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { streetui } from '../../../packages/dsl/dist/index.js';
import { signal, derived, effect, resource } from '../../../packages/state/dist/index.js';
import { createThemeTokens } from '../../../packages/core/dist/index.js';
import { createForm, required } from '../../../packages/forms/dist/index.js';
import { createRouter, createMemoryHistory } from '../../../packages/router/dist/index.js';
import { adoptServerStyles, readState, createRenderer } from '../../../packages/renderer/dist/index.js';

function catchError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

test('F1 bare-thunk text throws the M29 function-value error at builder time', () => {
  const error = catchError(() => {
    const app = streetui.app({ name: 'm31-f1' });
    app.page('p', (page) => {
      const count = signal(0);
      page.section('s', (section) => {
        section.text(() => String(count.get()));
      });
    });
  });
  assert.ok(error instanceof Error, `expected a throw, got ${String(error)}`);
  assert.match(error.message, /received a function/);
  assert.match(error.message, /derived\(\(\) => \.\.\.\)/);
});

test('F2 signals expose no .map — isActive().map is undefined at runtime', () => {
  const router = createRouter({
    routes: [{ path: '/', builder: () => {} }],
    history: createMemoryHistory('/'),
  });
  const active = router.isActive('/');
  assert.equal(typeof active.map, 'undefined', 'isActive() result must not expose .map');
  assert.equal(typeof active.get, 'function');
  assert.equal(active.get(), true);
  assert.equal(typeof signal(1).map, 'undefined');
  assert.equal(typeof derived(() => 1).map, 'undefined');
  // The supported reactive form for computed class strings:
  const computed = derived(() => (active.get() ? 'active' : ''));
  assert.equal(typeof computed.get(), 'string');
});

test('F3 createThemeTokens without the { light, dark } wrapper crashes on Object.keys(undefined)', () => {
  const error = catchError(() => createThemeTokens({ color: { primary: '#0070f3' } }));
  assert.ok(error instanceof TypeError, `expected TypeError, got ${String(error)}`);
  assert.match(error.message, /Cannot convert undefined or null to object/);
});

test('F4 effect registered before the signal declaration runs synchronously -> TDZ ReferenceError', () => {
  const error = catchError(() => {
    effect(() => {
      lateSignal.set('x');
    });
    const lateSignal = signal('');
  });
  assert.ok(error instanceof ReferenceError, `expected ReferenceError, got ${String(error)}`);
  assert.match(error.message, /before initialization|before its declaration/);
});

test('F5 field.error is a signal property, not a method', () => {
  const form = createForm({ initialValues: { name: '' }, validators: { name: [required('Required')] } });
  const nameField = form.field('name');
  assert.equal(typeof nameField.error, 'object', 'field.error must be a signal, not a function');
  const error = catchError(() => nameField.error());
  assert.ok(error instanceof TypeError, `expected TypeError, got ${String(error)}`);
  assert.match(error.message, /is not a function/);
});

test('F6 form.errors values are strings — .join on a field error throws', async () => {
  const form = createForm({ initialValues: { name: '' }, validators: { name: [required('Name is required.')] } });
  await form.submit();
  const nameError = form.errors.get().name;
  assert.equal(typeof nameError, 'string', 'per-field error must be a string');
  const error = catchError(() => nameError?.join(' '));
  assert.ok(error instanceof TypeError, `expected TypeError, got ${String(error)}`);
  assert.match(error.message, /\.join is not a function/);
});

test('F7 adoptServerStyles expects a DOMAdapter — a non-adapter yields "dom.head is not a function"', () => {
  // The recorded misuse (M28 r2 task-08) passed a real DOM Element; any object
  // without a head() method produces the identical crash the recordings show.
  const notAnAdapter = {};
  const error = catchError(() => adoptServerStyles(notAnAdapter, null));
  assert.ok(error instanceof TypeError, `expected TypeError, got ${String(error)}`);
  assert.match(error.message, /dom\.head is not a function/);
});

test('F8 SectionBuilder has no div() — only section()', () => {
  let sectionBuilder;
  const app = streetui.app({ name: 'm31-f8' });
  app.page('p', (page) => {
    page.section('s', (section) => {
      sectionBuilder = section;
    });
  });
  assert.ok(sectionBuilder, 'section builder callback must run');
  assert.equal(typeof sectionBuilder.div, 'undefined', 'section.div must not exist');
  assert.equal(typeof sectionBuilder.section, 'function');
});

test('F9 readState requires (dom, root) — a no-arg call crashes on undefined.querySelector', () => {
  const error = catchError(() => readState());
  assert.ok(error instanceof TypeError, `expected TypeError, got ${String(error)}`);
  assert.match(error.message, /querySelector/);
});

test('F10 resource exposes refetch (not reload) and is not callable', () => {
  const users = resource(async () => [1, 2, 3], { immediate: false });
  assert.equal(typeof users.refetch, 'function');
  assert.equal(typeof users.reload, 'undefined', 'resource.reload must not exist');
  assert.equal(typeof users, 'object', 'resource must not be callable');
  assert.equal(typeof users.data.get, 'function');
});

test('F11 renderer.hydrate declares exactly (compiled, container) — a third options argument is a TS-only error', () => {
  const renderer = createRenderer({ domAdapter: undefined });
  assert.equal(renderer.hydrate.length, 2, 'hydrate must declare exactly (compiled, container)');
});
