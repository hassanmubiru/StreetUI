/**
 * StreetUI Website — persistent application shell.
 *
 * Rendered once by mountRouter and kept across navigations. Contains:
 *   - skip link (a11y)
 *   - top navigation: brand (left) | links + theme toggle + search (right)
 *   - router outlet (the active page)
 *   - footer
 */

import { derived, type Signal, type ReadonlySignal } from 'streetui';
import type { ContainerDSL, PageDSL, Router } from 'streetui';
import { routerOutlet, ROUTER_OUTLET_KEY } from 'streetui';
import { navLink } from './components.js';
import { PRIMARY_NAV, searchContent, type SearchDoc } from './content.js';
import type { ThemeController } from './theme.js';
import { ds } from './design-system.js';

export interface ShellContext {
  readonly router: Router;
  readonly theme: ThemeController;
  readonly search: SearchState;
  readonly renderOutlet?: (content: ContainerDSL) => void;
}

export interface SearchState {
  readonly query: Signal<string>;
  readonly results: ReadonlySignal<SearchDoc[]>;
}

export function createSearchState(querySignal: Signal<string>): SearchState {
  return {
    query: querySignal,
    results: derived<SearchDoc[]>(() => searchContent(querySignal.get())),
  };
}

export function websiteShell(shell: PageDSL, ctx: ShellContext): void {
  const { router, theme, search } = ctx;

  // Skip link
  shell.section('skip', (s) => {
    s.link('Skip to content', { href: '#page-outlet', id: 'skip-link', class: ds.skipLink });
  }, { id: 'site-skip' });

  // Nav bar
  shell.section('nav', (n) => {
    n.container('nav-inner', (inner) => {

      // Left: brand wordmark as a plain link (not a heading)
      inner.link('StreetUI', { href: '/', id: 'nav-brand', class: ds.brand });

      // Right: links + controls
      inner.container('nav-right', (right) => {

        // Primary nav links
        right.container('nav-links', (links) => {
          for (const item of PRIMARY_NAV) {
            navLink(links, router, item);
          }
          links.link('GitHub', {
            href: 'https://github.com/hassanmubiru/StreetUI',
            external: true,
            id: 'nav-github',
            class: ds.navLinkItem,
          });
        }, { id: 'nav-links', class: ds.navLinks });

        // Theme toggle
        right.button(theme.label, {
          id: 'theme-toggle',
          onClick: () => theme.cycle(),
          class: ds.themeToggle,
        });

        // Search
        right.container('search', (sc) => {
          sc.input({
            id: 'search-input',
            type: 'search',
            placeholder: 'Search docs…',
            bind: search.query,
            class: ds.searchInput,
          });
          sc.listOf('search-results', search.results, (item, _i, content) => {
            content.link(`${item.title} — ${item.kind}`, {
              href: item.href,
              id: `search-result-${slugifyId(item.title)}-${item.kind}`,
              class: ds.searchResultItem,
            });
          }, { id: 'search-results', class: ds.searchResults });
          sc.when(
            derived(() => search.query.get().trim() !== '' && search.results.get().length === 0),
            (empty) => {
              empty.text('No matches.', { id: 'search-empty', class: ds.searchEmpty });
            },
          );
        }, { id: 'search-region', class: ds.searchRegion });

      }, { id: 'nav-right', class: ds.navRight });

    }, { id: 'nav-inner', class: ds.navInner });
  }, { id: 'site-nav', class: ds.navBar });

  // Route outlet
  if (ctx.renderOutlet !== undefined) {
    const fill = ctx.renderOutlet;
    shell.container(ROUTER_OUTLET_KEY, (c) => fill(c), { id: 'page-outlet' });
  } else {
    routerOutlet(shell, 'page-outlet');
  }

  // Footer
  shell.section('footer', (f) => {
    f.container('footer-inner', (fi) => {
      fi.text('Built with StreetUI — this site is a StreetUI application.', {
        id: 'footer-text',
        class: ds.footerText,
      });
      fi.link('MIT License', { href: '/about', id: 'footer-license', class: ds.inlineLink });
    }, { id: 'footer-inner', class: ds.footerInner });
  }, { id: 'site-footer', class: ds.footer });
}

function slugifyId(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}
