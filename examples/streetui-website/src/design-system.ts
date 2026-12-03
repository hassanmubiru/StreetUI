/**
 * StreetUI Website — design system (editorial/technical aesthetic).
 *
 * Design direction: clean, professional, opinionated typography — referencing
 * Stripe API docs, Tailwind docs, Linear. No excessive gradients, blurs, glows,
 * pill buttons, or heavy shadows. Purposeful whitespace, consistent vertical
 * rhythm, a restrained gray+accent palette.
 *
 * Token palette:
 *   Light: near-white background (#fafafa equiv), dark ink text, medium-gray
 *   secondary, very subtle borders.
 *   Dark: near-black (purpose-designed, not a simple inversion).
 *   Accent: a single medium-blue — not oversaturated. Used sparingly.
 *
 * This module is the single source of every visual class the website uses. It
 * is built ENTIRELY on StreetUI's public styling API — `style`, `layout`,
 * `text`, `form`, `a11y`, `overlay`, `cx` and the design `tokens` — with no CSS
 * file, no utility-class framework, and no second styling system.
 *
 * SSR DETERMINISM: every token is computed at module load, so importing this
 * module registers the complete rule set into the shared `styleRegistry` up
 * front. Routes only reference these pre-registered tokens; they never call
 * `style()` with fresh definitions at render time.
 *
 * THEMING: all color/space/type values are design tokens (`tokens.ref.*` →
 * `var(--…)`). Dark mode re-points variables via a single `data-theme` flip.
 */

import { style, cx, layout, text, form, a11y, tokens } from 'streetui';

const t = tokens.ref;

// ── Document & page scaffolding ────────────────────────────────────────────

/**
 * The app root: full-height column, token background + base body type.
 * Line-height 1.65 and a generous font-size establish the reading baseline.
 */
export const appRoot = cx(
  layout.stack({ gap: '0' }),
  style({
    minHeight: '100vh',
    background: t.surface.background,
    color: t.content.primary,
    fontFamily: t.font.sans,
    fontSize: t.size.md,
    lineHeight: '1.65',
  }),
);

/** Width-capped, centered content column reused by every landmark. */
export const pageContainer = layout.container({ max: 1120, padX: '5' });

/**
 * A route section landmark: substantial vertical breathing room. Uses t.space['10']
 * (64px) as the top/bottom padding — more spacious than the previous '8'.
 */
export const pageSection = cx(
  pageContainer,
  layout.stack({ gap: '6' }),
  style({ paddingTop: t.space['10'], paddingBottom: t.space['10'] }),
);

/** The body container inside a section — a comfortable reading stack. */
export const pageBody = layout.stack({ gap: '5' });

/**
 * The page h1. Large, tight letter-spacing — editorial weight. No decoration.
 * Routes supply their own heading node; this class applies the visual treatment.
 */
export const pageTitle = cx(
  text.heading({ level: 1 }),
  style({
    letterSpacing: '-0.028em',
    lineHeight: '1.15',
    fontWeight: t.weight.bold,
  }),
);

/**
 * The lead paragraph under the page title.
 * Muted, one step larger than body, measured at 65ch for comfortable reading.
 */
export const pageLead = cx(
  text.body({ muted: true, measure: '65ch' }),
  style({ fontSize: t.size.lg, lineHeight: '1.6' }),
);

/**
 * A section sub-heading (h2). Meaningfully smaller than the page title,
 * still tight letter-spacing, medium-to-semibold weight.
 */
export const sectionHeading = cx(
  text.heading({ level: 2 }),
  style({
    letterSpacing: '-0.018em',
    lineHeight: '1.25',
    fontWeight: t.weight.semibold,
  }),
);

/**
 * Default running-text body copy. Measured at 68ch to prevent overly long lines.
 * Line-height 1.7 for readability.
 */
export const bodyText = cx(
  text.body({ measure: '68ch' }),
  style({ lineHeight: '1.7' }),
);

/** The smallest supporting/metadata text. */
export const metaText = text.caption();

/** An inline, token-accented hyperlink with accessible focus/hover. */
export const inlineLink = text.link();

// ── Top navigation bar ──────────────────────────────────────────────────────

/**
 * The sticky top navigation landmark.
 * Thin, unobtrusive — a clean bottom border separates it from content. No
 * box-shadow, no blur backdrop. Background matches the page, reinforcing the
 * "document" aesthetic rather than the "floating card" aesthetic.
 */
export const navBar = cx(
  style({
    position: 'sticky',
    top: 0,
    zIndex: t.z.dropdown,
    background: t.surface.background,
    borderWidth: '0 0 1px 0',
    borderStyle: 'solid',
    borderColor: t.border.default,
  }),
);

/**
 * The inner nav row: brand on the left, links + controls on the right.
 * Wraps on narrow viewports (responsive, no JS). Generous padding keeps the
 * bar from feeling cramped.
 */
export const navInner = cx(
  pageContainer,
  layout.row({ gap: '5', align: 'center', justify: 'between', wrap: true }),
  style({ paddingTop: t.space['3'], paddingBottom: t.space['3'] }),
);

/**
 * The site wordmark. Medium weight — confident but not shouting. Tight
 * letter-spacing gives it a compact, technical feel. No underline.
 */
export const brand = style({
  fontFamily: t.font.sans,
  fontSize: t.size.md,
  fontWeight: t.weight.semibold,
  letterSpacing: '-0.02em',
  color: t.content.primary,
  textDecoration: 'none',
});

/** The horizontal group of primary nav links. */
export const navLinks = layout.row({ gap: '1', align: 'center', wrap: true });

/**
 * A single primary nav link. Quiet by default: secondary color, no background.
 * On hover: primary text color. The active state is communicated by a small
 * bottom border accent (applied alongside this class in the shell).
 * Compact padding, no border-radius pill — just a subtle rectangle.
 */
export const navLinkItem = style({
  fontSize: t.size.sm,
  fontWeight: t.weight.medium,
  color: t.content.secondary,
  textDecoration: 'none',
  borderRadius: t.radius.sm,
  paddingTop: t.space['1'],
  paddingBottom: t.space['1'],
  paddingLeft: t.space['2'],
  paddingRight: t.space['2'],
  transition: `color ${t.duration.fast} ${t.easing.standard}`,
  on: {
    hover: { color: t.content.primary },
    focusVisible: { outline: `2px solid ${t.focus.ring}`, outlineOffset: 2 },
  },
});

/** The "(active)" marker — visually hidden, communicates state to screen readers. */
export const navActiveMark = cx(
  a11y.visuallyHidden(),
);

/** The region holding the theme toggle + search, right-aligned. */
export const navControls = layout.row({ gap: '3', align: 'center', wrap: true });

/**
 * The theme toggle. Compact outline button — `1px solid` border, transparent
 * fill. Square-ish corners (not pill). Clear hover state via background change.
 * This is secondary chrome — it should not compete with nav links visually.
 */
export const themeToggle = style({
  fontFamily: t.font.sans,
  fontSize: t.size.xs,
  fontWeight: t.weight.medium,
  letterSpacing: '0.02em',
  color: t.content.secondary,
  background: 'transparent',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: t.border.default,
  borderRadius: t.radius.sm,
  paddingTop: t.space['1'],
  paddingBottom: t.space['1'],
  paddingLeft: t.space['2'],
  paddingRight: t.space['2'],
  cursor: 'pointer',
  appearance: 'none',
  transition: `color ${t.duration.fast} ${t.easing.standard}, border-color ${t.duration.fast} ${t.easing.standard}`,
  on: {
    hover: { color: t.content.primary, borderColor: t.border.strong },
    focusVisible: { outline: 'none', boxShadow: `0 0 0 3px ${t.focus.ring}` },
  },
});

// ── Search box + results ────────────────────────────────────────────────────

/** The docs-search region: a small vertical stack (input over results). */
export const searchRegion = cx(
  layout.stack({ gap: '1' }),
  style({ position: 'relative', minWidth: 180 }),
);

/**
 * The search text input. Compact — slightly smaller padding and font size than
 * body copy. The form.input() preset provides focus ring and border baseline.
 */
export const searchInput = cx(
  form.input(),
  style({
    fontSize: t.size.sm,
    paddingTop: t.space['1'],
    paddingBottom: t.space['1'],
    borderRadius: t.radius.sm,
  }),
);

/**
 * The live results list. A floating card with a sharp enough radius and a single
 * border. No dramatic shadow — just enough elevation to read as floating.
 */
export const searchResults = cx(
  layout.stack({ gap: '0' }),
  style({
    background: t.surface.raised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: t.border.default,
    borderRadius: t.radius.md,
    boxShadow: t.shadow.sm,
    paddingTop: t.space['1'],
    paddingBottom: t.space['1'],
  }),
);

/** A single search result link. */
export const searchResultItem = cx(
  text.link(),
  style({
    fontSize: t.size.sm,
    textDecoration: 'none',
    paddingTop: t.space['1'],
    paddingBottom: t.space['1'],
    paddingLeft: t.space['2'],
    paddingRight: t.space['2'],
    borderRadius: t.radius.sm,
    on: { hover: { background: t.surface.sunken } },
  }),
);

/** The "No matches." empty-state line. */
export const searchEmpty = cx(
  text.caption(),
  style({
    paddingTop: t.space['1'],
    paddingBottom: t.space['1'],
    paddingLeft: t.space['2'],
    paddingRight: t.space['2'],
    color: t.content.muted,
  }),
);

// ── Footer ──────────────────────────────────────────────────────────────────

/**
 * The site footer. Low-profile: just a top border separating it from content.
 * Minimal background differentiation — same as page background. No heavy weight.
 */
export const footer = cx(
  style({
    borderWidth: '1px 0 0 0',
    borderStyle: 'solid',
    borderColor: t.border.default,
    marginTop: t.space['10'],
  }),
);

/** The inner footer row (same container width as the page). */
export const footerInner = cx(
  pageContainer,
  layout.row({ gap: '4', align: 'center', justify: 'between', wrap: true }),
  style({ paddingTop: t.space['5'], paddingBottom: t.space['5'] }),
);

/** Footer supporting text. */
export const footerText = cx(
  text.caption(),
  style({ color: t.content.muted }),
);

// ── Skip link (a11y) ────────────────────────────────────────────────────────

/** The "skip to content" link: hidden until keyboard focus. */
export const skipLink = a11y.skipLink();

// ── Cards & grids ───────────────────────────────────────────────────────────

/**
 * A content card. Minimal: subtle border, no shadow, sharp-ish radius (md not lg).
 * Hover: a slight border-color shift — no dramatic glow or lift. The hover
 * effect is intentionally micro: enough to signal interactivity, nothing more.
 */
export const card = cx(
  layout.stack({ gap: '3' }),
  style({
    background: t.surface.raised,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: t.border.default,
    borderRadius: t.radius.md,
    padding: t.space['5'],
    transition: `border-color ${t.duration.fast} ${t.easing.standard}`,
    on: { hover: { borderColor: t.border.strong } },
  }),
);

/** A responsive auto-fill grid of cards. */
export const cardGrid = layout.grid({ columns: 'auto', min: 240, gap: '4' });

/**
 * A two-column feature grid that collapses to one column on small screens.
 * Gap slightly tighter than cardGrid — features read as a cohesive pair.
 */
export const featureGrid = style({
  display: 'grid',
  gap: t.space['4'],
  gridTemplateColumns: { base: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
});

// ── Code blocks ─────────────────────────────────────────────────────────────

/**
 * A labelled code-example wrapper: the label sits above a surface that's
 * slightly offset from the page background — a sunken tint rather than a raised
 * one, reinforcing the "terminal/document" reading.
 */
export const codeBlock = layout.stack({ gap: '2' });

/**
 * The small caption above a code sample.
 * Uppercase, spaced — the classic technical documentation label style.
 */
export const codeLabel = cx(
  text.label(),
  style({
    fontSize: t.size.xs,
    fontWeight: t.weight.semibold,
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    color: t.content.muted,
  }),
);

/**
 * The <pre> surface: monospace, slightly smaller than body, good padding.
 * Sunken background makes it read as a code environment distinct from prose.
 */
export const codeSurface = cx(
  text.pre(),
  style({
    background: t.surface.sunken,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: t.border.subtle,
    fontSize: t.size.sm,
    lineHeight: '1.6',
    overflowX: 'auto',
  }),
);

/** Inline monospace code inside prose. */
export const inlineCode = cx(
  text.code(),
  style({
    background: t.surface.sunken,
    borderRadius: t.radius.sm,
    paddingLeft: t.space['1'],
    paddingRight: t.space['1'],
    fontSize: '0.875em',
  }),
);

// ── Breadcrumbs ─────────────────────────────────────────────────────────────

/** The breadcrumb trail row. */
export const breadcrumbTrail = cx(
  layout.row({ gap: '2', align: 'center', wrap: true }),
  text.caption(),
);

/** A breadcrumb link. */
export const breadcrumbLink = cx(
  text.link(),
  style({ fontSize: t.size.xs, textDecoration: 'none' }),
);

/** The final (current-page) breadcrumb crumb — plain, de-emphasised. */
export const breadcrumbCurrent = cx(
  text.caption(),
  style({ color: t.content.muted }),
);

// ── Buttons ─────────────────────────────────────────────────────────────────

/**
 * The primary CTA button. Solid accent fill, white text, slightly square radius.
 * Not a gradient, not pill-shaped — a clean, deliberate action surface.
 * Uses form.button() as the baseline then overrides the radius to be less round.
 */
export const buttonPrimary = cx(
  form.button(),
  style({
    borderRadius: t.radius.md,
    fontSize: t.size.sm,
    fontWeight: t.weight.semibold,
  }),
);

/**
 * A secondary (outline) button. `1px solid` border, transparent fill.
 * Same compact sizing as buttonPrimary, with matching radius (md, not full).
 * Hover: fills with the sunken surface tint.
 */
export const buttonSecondary = style({
  fontFamily: t.font.sans,
  fontSize: t.size.sm,
  fontWeight: t.weight.semibold,
  color: t.content.primary,
  background: 'transparent',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: t.border.strong,
  borderRadius: t.radius.md,
  paddingTop: t.space['2'],
  paddingBottom: t.space['2'],
  paddingLeft: t.space['4'],
  paddingRight: t.space['4'],
  cursor: 'pointer',
  appearance: 'none',
  textDecoration: 'none',
  lineHeight: '1',
  transition: `background ${t.duration.fast} ${t.easing.standard}, border-color ${t.duration.fast} ${t.easing.standard}`,
  on: {
    hover: { background: t.surface.sunken, borderColor: t.border.strong },
    focusVisible: { outline: 'none', boxShadow: `0 0 0 3px ${t.focus.ring}` },
  },
});

/** A row of hero CTA links/buttons. Left-aligned flow. */
export const ctaRow = layout.row({ gap: '3', align: 'center', wrap: true });

// ── Badges, alerts, tables ──────────────────────────────────────────────────

/**
 * A small inline badge for tags or status. Rectangular corners (sm, not full),
 * subtle accent tint — not the bright pill of "startup badge" aesthetics.
 */
export const badge = style({
  display: 'inline-flex',
  alignItems: 'center',
  fontSize: t.size.xs,
  fontWeight: t.weight.medium,
  color: t.accent.primary,
  background: t.surface.sunken,
  borderRadius: t.radius.sm,
  paddingLeft: t.space['2'],
  paddingRight: t.space['2'],
  paddingTop: 2,
  paddingBottom: 2,
  letterSpacing: '0.03em',
});

/**
 * An informational callout surface. Left-border accent stripe is a classic
 * documentation callout — recognizable without being loud.
 */
export const alert = cx(
  layout.stack({ gap: '2' }),
  style({
    background: t.surface.sunken,
    borderStyle: 'solid',
    borderColor: t.border.subtle,
    borderWidth: 1,
    borderLeft: `3px solid ${t.accent.primary}`,
    borderRadius: t.radius.md,
    padding: t.space['4'],
  }),
);

/** A simple API/data table surface. */
export const table = style({
  width: '100%',
  fontSize: t.size.sm,
  color: t.content.primary,
});

// ── Docs layout (sidebar + content) ─────────────────────────────────────────

/**
 * A docs two-pane layout: a sidebar nav column and the content column. Single
 * column on small screens, two columns from `md` up (responsive, no JS).
 * Sidebar slightly narrower than typical — 200px is enough for doc nav labels.
 */
export const docsLayout = style({
  display: 'grid',
  gap: t.space['8'],
  gridTemplateColumns: { base: '1fr', md: '200px minmax(0, 1fr)' },
  alignItems: 'start',
});

/**
 * The sticky docs sidebar column.
 * Sticks below the nav bar (top: 64px equivalent = space['8']).
 */
export const docsSidebar = cx(
  layout.stack({ gap: '2' }),
  style({ position: 'sticky', top: t.space['8'] }),
);

/** A grouped list of links in the sidebar or an index page. */
export const linkList = layout.stack({ gap: '2' });

/** The namespace object — one import for the whole design system. */
export const ds = {
  appRoot, pageContainer, pageSection, pageBody, pageTitle, pageLead,
  sectionHeading, bodyText, metaText, inlineLink,
  navBar, navInner, brand, navLinks, navLinkItem, navActiveMark, navControls, themeToggle,
  searchRegion, searchInput, searchResults, searchResultItem, searchEmpty,
  footer, footerInner, footerText, skipLink,
  card, cardGrid, featureGrid,
  codeBlock, codeLabel, codeSurface, inlineCode,
  breadcrumbTrail, breadcrumbLink, breadcrumbCurrent,
  buttonPrimary, buttonSecondary, ctaRow,
  badge, alert, table,
  docsLayout, docsSidebar, linkList,
} as const;
