import { describe, it, expect, beforeEach } from 'vitest';
import { resetIdCounter } from '@streetui/core';
import { createRouter } from './router.js';
import { createMemoryHistory } from './history.js';
import { mountRouter } from './mount-router.js';
import type { RouteDefinition, RouteMatch } from './types.js';

beforeEach(() => resetIdCounter());

describe('RouteDefinition.meta', () => {
  it('surfaces meta on RouteMatch and RouteContext, defaulting to {}', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let seenMeta: Readonly<Record<string, unknown>> | undefined;
    const routes: RouteDefinition[] = [
      {
        path: '/dash',
        meta: { title: 'Dashboard', requiresAuth: true },
        builder: (page, ctx) => {
          seenMeta = ctx.meta;
          page.section('d', (s) => s.heading('Dash', { id: 'dash-title' }));
        },
      },
      { path: '/plain', builder: (page) => page.section('p', (s) => s.heading('P', { id: 'plain-title' })) },
    ];

    const router = createRouter({ routes, history: createMemoryHistory('/dash') });
    const mounted = mountRouter(router, { container });

    const match: RouteMatch = router.currentRoute.peek();
    expect(match.meta).toEqual({ title: 'Dashboard', requiresAuth: true });
    expect(seenMeta).toBe(match.meta);

    router.navigate('/plain');
    expect(router.currentRoute.peek().meta).toEqual({});

    mounted.unmount();
    container.remove();
  });
});

describe('RouteDefinition.redirect', () => {
  it('redirects before the builder runs and replaces the history entry', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let oldBuilt = false;
    const history = createMemoryHistory('/');
    const routes: RouteDefinition[] = [
      {
        path: '/old',
        redirect: '/new',
        builder: (page) => {
          oldBuilt = true;
          page.section('old', (s) => s.heading('Old', { id: 'old-title' }));
        },
      },
      { path: '/new', builder: (page) => page.section('new', (s) => s.heading('New', { id: 'new-title' })) },
    ];
    const router = createRouter({ routes, history });
    const mounted = mountRouter(router, { container });

    router.navigate('/old');

    expect(oldBuilt).toBe(false);
    expect(container.querySelector('#old-title')).toBeNull();
    expect(container.querySelector('#new-title')).not.toBeNull();
    expect(router.currentRoute.peek().path).toBe('/new');
    // replace, not push: the redirect did not add a history entry.
    expect(history.location().pathname).toBe('/new');

    mounted.unmount();
    container.remove();
  });

  it('resolves a redirect on the very first render at mount time', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let rootBuilt = false;
    const routes: RouteDefinition[] = [
      {
        path: '/',
        redirect: '/home',
        builder: (page) => {
          rootBuilt = true;
          page.section('root', (s) => s.heading('Root', { id: 'root-title' }));
        },
      },
      { path: '/home', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
    ];
    const router = createRouter({ routes, history: createMemoryHistory('/') });
    const mounted = mountRouter(router, { container });

    expect(rootBuilt).toBe(false);
    expect(container.querySelector('#root-title')).toBeNull();
    expect(container.querySelector('#home-title')).not.toBeNull();
    expect(router.currentRoute.peek().path).toBe('/home');

    mounted.unmount();
    container.remove();
  });

  it('throws a clear diagnostic on a redirect loop', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const routes: RouteDefinition[] = [
      { path: '/a', redirect: '/b', builder: () => { /* unreachable */ } },
      { path: '/b', redirect: '/a', builder: () => { /* unreachable */ } },
      { path: '/', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
    ];
    const router = createRouter({ routes, history: createMemoryHistory('/') });
    const mounted = mountRouter(router, { container });

    expect(() => router.navigate('/a')).toThrow(/Redirect loop/);

    mounted.unmount();
    container.remove();
  });
});

describe('RouteDefinition.beforeEnter', () => {
  it('returning false aborts navigation and keeps the current route mounted', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let adminBuilt = false;
    const routes: RouteDefinition[] = [
      { path: '/home', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
      {
        path: '/admin',
        beforeEnter: () => false,
        builder: (page) => {
          adminBuilt = true;
          page.section('admin', (s) => s.heading('Admin', { id: 'admin-title' }));
        },
      },
    ];
    const history = createMemoryHistory('/home');
    const router = createRouter({ routes, history });
    const mounted = mountRouter(router, { container });

    expect(container.querySelector('#home-title')).not.toBeNull();

    router.navigate('/admin');

    expect(adminBuilt).toBe(false);
    expect(container.querySelector('#admin-title')).toBeNull();
    expect(container.querySelector('#home-title')).not.toBeNull();

    mounted.unmount();
    container.remove();
  });

  it('rolls the URL and currentRoute back to the mounted route when a guard aborts', () => {
    // A guard returning false is the normal auth pattern. The outlet keeps the
    // old route, so `currentRoute`, history and `isActive()` must agree with it —
    // otherwise the address bar says /admin while /home is rendered.
    const container = document.createElement('div');
    document.body.appendChild(container);

    const routes: RouteDefinition[] = [
      { path: '/home', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
      { path: '/admin', beforeEnter: () => false, builder: (page) => page.section('admin', (s) => s.heading('Admin', { id: 'admin-title' })) },
    ];
    const history = createMemoryHistory('/home');
    const router = createRouter({ routes, history });
    const mounted = mountRouter(router, { container });

    router.navigate('/admin');

    expect(router.currentRoute.peek().path).toBe('/home');
    expect(history.location().pathname).toBe('/home');
    expect(router.isActive('/admin').get()).toBe(false);
    expect(router.isActive('/home').get()).toBe(true);
    expect(container.querySelector('#home-title')).not.toBeNull();

    mounted.unmount();
    container.remove();
  });

  it('rolls back to the mounted route after a redirect loop throws, and stays usable', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const routes: RouteDefinition[] = [
      { path: '/a', redirect: '/b', builder: () => { /* unreachable */ } },
      { path: '/b', redirect: '/a', builder: () => { /* unreachable */ } },
      { path: '/home', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
    ];
    const history = createMemoryHistory('/home');
    const router = createRouter({ routes, history });
    const mounted = mountRouter(router, { container });

    expect(() => router.navigate('/a')).toThrow(/Redirect loop/);

    // The outlet still shows /home, so the router state must say /home.
    expect(router.currentRoute.peek().path).toBe('/home');
    expect(history.location().pathname).toBe('/home');
    expect(container.querySelector('#home-title')).not.toBeNull();

    // The router remains usable, and the redirect counter was reset (a second
    // loop still throws rather than silently succeeding on a stale depth).
    router.navigate('/home');
    expect(router.currentRoute.peek().path).toBe('/home');
    expect(() => router.navigate('/a')).toThrow(/Redirect loop/);

    mounted.unmount();
    container.remove();
  });

  it('returning a string redirects there instead of mounting', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let guardedBuilt = false;
    const routes: RouteDefinition[] = [
      { path: '/home', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
      {
        path: '/private',
        beforeEnter: () => '/login',
        builder: (page) => {
          guardedBuilt = true;
          page.section('private', (s) => s.heading('Private', { id: 'private-title' }));
        },
      },
      { path: '/login', builder: (page) => page.section('login', (s) => s.heading('Login', { id: 'login-title' })) },
    ];
    const router = createRouter({ routes, history: createMemoryHistory('/home') });
    const mounted = mountRouter(router, { container });

    router.navigate('/private');

    expect(guardedBuilt).toBe(false);
    expect(container.querySelector('#login-title')).not.toBeNull();
    expect(router.currentRoute.peek().path).toBe('/login');

    mounted.unmount();
    container.remove();
  });

  it('receives meta in its context and proceeds when it returns void/true', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    let guardMeta: Readonly<Record<string, unknown>> | undefined;
    const routes: RouteDefinition[] = [
      {
        path: '/guarded',
        meta: { role: 'editor' },
        beforeEnter: (ctx) => {
          guardMeta = ctx.meta;
        },
        builder: (page) => page.section('g', (s) => s.heading('Guarded', { id: 'guarded-title' })),
      },
    ];
    const router = createRouter({ routes, history: createMemoryHistory('/guarded') });
    const mounted = mountRouter(router, { container });

    expect(guardMeta).toEqual({ role: 'editor' });
    expect(container.querySelector('#guarded-title')).not.toBeNull();

    mounted.unmount();
    container.remove();
  });

  it('throws a clear diagnostic on a guard redirect loop', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const routes: RouteDefinition[] = [
      { path: '/g1', beforeEnter: () => '/g2', builder: () => { /* unreachable */ } },
      { path: '/g2', beforeEnter: () => '/g1', builder: () => { /* unreachable */ } },
      { path: '/', builder: (page) => page.section('home', (s) => s.heading('Home', { id: 'home-title' })) },
    ];
    const router = createRouter({ routes, history: createMemoryHistory('/') });
    const mounted = mountRouter(router, { container });

    expect(() => router.navigate('/g1')).toThrow(/Guard redirect loop/);

    mounted.unmount();
    container.remove();
  });
});
