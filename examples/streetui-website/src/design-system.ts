/**
 * StreetUI Website — design system (concrete values, no CSS custom properties).
 *
 * All colors, spacing, radii, and type values are literal hex/px strings.
 * No `tokens.ref.*` → no dependency on CSS custom properties being defined.
 *
 * Design: clean professional developer-docs aesthetic.
 * Palette — light:
 *   bg #ffffff, surface #f9fafb, sunken #f3f4f6
 *   border #e5e7eb, border-strong #d1d5db
 *   text-primary #111827, text-secondary #6b7280, text-muted #9ca3af
 *   accent #2563eb, accent-hover #1d4ed8
 *   code-bg #f8fafc, code-border #e2e8f0
 */

import { style, cx, layout, text, form, a11y } from 'streetui';

// ── Font stack ──────────────────────────────────────────────────────────────

const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

// ── Document & page scaffolding ─────────────────────────────────────────────

export const appRoot = style({
  minHeight: '100vh',
  background: '#ffffff',
  color: '#111827',
  fontFamily: FONT_SANS,
  fontSize: '16px',
  lineHeight: '1.5',
  display: 'flex',
  flexDirection: 'column',
});

export const pageContainer = style({
  width: '100%',
  maxWidth: 1120,
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
});

export const pageSection = cx(
  pageContainer,
  style({
    paddingTop: '64px',
    paddingBottom: '64px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  }),
);

export const pageBody = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
});

export const pageTitle = style({
  fontFamily: FONT_SANS,
  fontSize: '52px',
  fontWeight: '800',
  color: '#0f172a',
  letterSpacing: '-0.04em',
  lineHeight: '1.05',
});

export const pageLead = style({
  fontFamily: FONT_SANS,
  fontSize: '18px',
  color: '#6b7280',
  maxWidth: '560px',
  lineHeight: '1.6',
  marginTop: '16px',
});

export const sectionHeading = style({
  fontFamily: FONT_SANS,
  fontSize: '18px',
  fontWeight: '600',
  color: '#111827',
  letterSpacing: '-0.01em',
  lineHeight: '1.3',
});

export const bodyText = style({
  fontFamily: FONT_SANS,
  fontSize: '14px',
  color: '#6b7280',
  lineHeight: '1.6',
});

export const metaText = style({
  fontFamily: FONT_SANS,
  fontSize: '12px',
  color: '#9ca3af',
  lineHeight: '1.5',
});

export const inlineLink = style({
  color: '#2563eb',
  textDecoration: 'none',
  cursor: 'pointer',
  on: {
    hover: { textDecoration: 'underline' },
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 2 },
  },
});

// ── Top navigation bar ───────────────────────────────────────────────────────

export const navBar = style({
  position: 'sticky',
  top: 0,
  zIndex: 50,
  background: '#ffffff',
  borderWidth: '0 0 1px 0',
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
});

export const navInner = style({
  width: '100%',
  maxWidth: 1120,
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
  height: '64px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
});

export const brand = style({
  fontFamily: FONT_SANS,
  fontSize: '18px',
  fontWeight: '700',
  color: '#111827',
  textDecoration: 'none',
  letterSpacing: '-0.02em',
});

export const navLinks = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '4px',
  alignItems: 'center',
});

export const navLinkItem = style({
  fontFamily: FONT_SANS,
  fontSize: '14px',
  fontWeight: '500',
  color: '#374151',
  textDecoration: 'none',
  borderRadius: '6px',
  paddingTop: '6px',
  paddingBottom: '6px',
  paddingLeft: '12px',
  paddingRight: '12px',
  on: {
    hover: { background: '#f9fafb', color: '#111827' },
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 2 },
  },
});

export const navActiveMark = a11y.visuallyHidden();

/** The right-hand side of the nav: links + theme toggle + search, all in a row. */
export const navRight = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '16px',
  alignItems: 'center',
});

/** @deprecated use navRight — kept for compatibility */
export const navControls = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '8px',
  alignItems: 'center',
});

export const themeToggle = style({
  fontFamily: FONT_SANS,
  fontSize: '13px',
  fontWeight: '500',
  color: '#374151',
  background: '#ffffff',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#d1d5db',
  borderRadius: '6px',
  paddingTop: '6px',
  paddingBottom: '6px',
  paddingLeft: '12px',
  paddingRight: '12px',
  cursor: 'pointer',
  appearance: 'none',
  on: {
    hover: { background: '#f9fafb', borderColor: '#9ca3af' },
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 2 },
  },
});

// ── Search box + results ─────────────────────────────────────────────────────

export const searchRegion = style({
  position: 'relative',
  minWidth: '180px',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
});

export const searchInput = style({
  fontFamily: FONT_SANS,
  fontSize: '13px',
  color: '#111827',
  background: '#ffffff',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#d1d5db',
  borderRadius: '6px',
  paddingTop: '6px',
  paddingBottom: '6px',
  paddingLeft: '12px',
  paddingRight: '12px',
  width: '100%',
  appearance: 'none',
  on: {
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 2, borderColor: '#2563eb' },
  },
});

export const searchResults = style({
  background: '#ffffff',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
  borderRadius: '8px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
  paddingTop: '4px',
  paddingBottom: '4px',
  display: 'flex',
  flexDirection: 'column',
  gap: '0',
});

export const searchResultItem = style({
  fontFamily: FONT_SANS,
  fontSize: '14px',
  color: '#374151',
  textDecoration: 'none',
  paddingTop: '6px',
  paddingBottom: '6px',
  paddingLeft: '12px',
  paddingRight: '12px',
  borderRadius: '6px',
  cursor: 'pointer',
  on: {
    hover: { background: '#f9fafb', color: '#111827' },
  },
});

export const searchEmpty = style({
  fontFamily: FONT_SANS,
  fontSize: '13px',
  color: '#9ca3af',
  paddingTop: '6px',
  paddingBottom: '6px',
  paddingLeft: '12px',
  paddingRight: '12px',
});

// ── Footer ───────────────────────────────────────────────────────────────────

export const footer = style({
  borderWidth: '1px 0 0 0',
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
  marginTop: '64px',
});

export const footerInner = style({
  width: '100%',
  maxWidth: 1120,
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
  paddingTop: '32px',
  paddingBottom: '32px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
});

export const footerText = style({
  fontFamily: FONT_SANS,
  fontSize: '13px',
  color: '#9ca3af',
});

// ── Skip link (a11y) ─────────────────────────────────────────────────────────

export const skipLink = style({
  position: 'absolute',
  left: '-9999px',
  top: 'auto',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  on: {
    focusVisible: {
      left: '8px',
      top: '8px',
      width: 'auto',
      height: 'auto',
      overflow: 'visible',
    },
  },
});

// ── Cards & grids ─────────────────────────────────────────────────────────────

export const card = style({
  background: '#f9fafb',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
  borderRadius: '12px',
  padding: '24px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  transition: 'border-color 150ms ease',
  on: {
    hover: { borderColor: '#2563eb' },
  },
});

export const cardGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
  gap: '20px',
});

export const featureGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: '20px',
});

// ── Code blocks ───────────────────────────────────────────────────────────────

export const codeBlock = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
});

export const codeLabel = style({
  fontFamily: FONT_SANS,
  fontSize: '11px',
  fontWeight: '500',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#94a3b8',
});

export const codeSurface = style({
  fontFamily: FONT_MONO,
  fontSize: '13px',
  color: '#1e293b',
  background: '#f8fafc',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#e2e8f0',
  borderRadius: '8px',
  padding: '16px',
  whiteSpace: 'pre',
  overflowX: 'auto',
});

export const inlineCode = style({
  fontFamily: FONT_MONO,
  fontSize: '0.875em',
  color: '#334155',
  background: '#f1f5f9',
  borderRadius: '4px',
  paddingLeft: '6px',
  paddingRight: '6px',
  paddingTop: '2px',
  paddingBottom: '2px',
});

// ── Breadcrumbs ───────────────────────────────────────────────────────────────

export const breadcrumbTrail = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '8px',
  alignItems: 'center',
  fontSize: '12px',
  color: '#9ca3af',
});

export const breadcrumbLink = style({
  fontFamily: FONT_SANS,
  fontSize: '12px',
  color: '#2563eb',
  textDecoration: 'none',
  on: {
    hover: { textDecoration: 'underline' },
  },
});

export const breadcrumbCurrent = style({
  fontFamily: FONT_SANS,
  fontSize: '12px',
  color: '#9ca3af',
});

// ── Buttons ───────────────────────────────────────────────────────────────────

export const buttonPrimary = style({
  fontFamily: FONT_SANS,
  fontSize: '15px',
  fontWeight: '600',
  color: '#ffffff',
  background: '#2563eb',
  borderWidth: 0,
  borderStyle: 'solid',
  borderRadius: '8px',
  paddingTop: '10px',
  paddingBottom: '10px',
  paddingLeft: '20px',
  paddingRight: '20px',
  cursor: 'pointer',
  appearance: 'none',
  textDecoration: 'none',
  lineHeight: '1.4',
  display: 'inline-flex',
  alignItems: 'center',
  transition: 'background 150ms ease',
  on: {
    hover: { background: '#1d4ed8' },
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 3 },
  },
});

export const buttonSecondary = style({
  fontFamily: FONT_SANS,
  fontSize: '15px',
  fontWeight: '500',
  color: '#374151',
  background: '#ffffff',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#d1d5db',
  borderRadius: '8px',
  paddingTop: '10px',
  paddingBottom: '10px',
  paddingLeft: '20px',
  paddingRight: '20px',
  cursor: 'pointer',
  appearance: 'none',
  textDecoration: 'none',
  lineHeight: '1.4',
  display: 'inline-flex',
  alignItems: 'center',
  transition: 'background 150ms ease, border-color 150ms ease',
  on: {
    hover: { background: '#f9fafb', borderColor: '#9ca3af' },
    focusVisible: { outline: '2px solid #2563eb', outlineOffset: 3 },
  },
});

export const ctaRow = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '12px',
  alignItems: 'center',
  marginTop: '32px',
  flexWrap: 'wrap',
});

// ── Badges, alerts, tables ───────────────────────────────────────────────────

export const badge = style({
  display: 'inline-flex',
  alignItems: 'center',
  fontFamily: FONT_SANS,
  fontSize: '11px',
  fontWeight: '500',
  color: '#2563eb',
  background: '#eff6ff',
  borderRadius: '9999px',
  paddingLeft: '8px',
  paddingRight: '8px',
  paddingTop: '2px',
  paddingBottom: '2px',
  letterSpacing: '0.03em',
});

export const alert = style({
  background: '#eff6ff',
  borderStyle: 'solid',
  borderColor: '#2563eb',
  borderWidth: '0 0 0 3px',
  borderRadius: '0 8px 8px 0',
  padding: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
});

export const table = style({
  width: '100%',
  fontFamily: FONT_SANS,
  fontSize: '14px',
  color: '#111827',
});

// ── Docs layout (sidebar + content) ──────────────────────────────────────────

export const docsLayout = style({
  display: 'grid',
  gridTemplateColumns: '220px 1fr',
  gap: '32px',
  alignItems: 'start',
});

export const docsSidebar = style({
  position: 'sticky',
  top: '72px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
});

export const linkList = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
});

// ── Hero section ─────────────────────────────────────────────────────────────

// ── Hero section (dark background) ───────────────────────────────────────────

/** Full-width dark hero band — #0f172a slate, like Vercel/Linear. */
export const heroSection = style({
  background: '#0f172a',
  paddingTop: '112px',
  paddingBottom: '112px',
});

/** Centered hero content, max 760px. */
export const heroInner = style({
  width: '100%',
  maxWidth: '760px',
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
});

/** Version pill above the h1 — blue tint on dark. */
export const heroEyebrow = style({
  display: 'inline-flex',
  alignItems: 'center',
  fontFamily: FONT_SANS,
  fontSize: '12px',
  fontWeight: '500',
  color: '#93c5fd',
  background: 'rgba(59,130,246,0.15)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'rgba(59,130,246,0.3)',
  borderRadius: '9999px',
  paddingLeft: '12px',
  paddingRight: '12px',
  paddingTop: '4px',
  paddingBottom: '4px',
  letterSpacing: '0.02em',
  marginBottom: '32px',
});

/** Hero h1 — white on dark, very large. */
export const heroTitle = style({
  fontFamily: FONT_SANS,
  fontSize: '56px',
  fontWeight: '800',
  color: '#f8fafc',
  letterSpacing: '-0.04em',
  lineHeight: '1.05',
  marginBottom: '20px',
});

/** Hero lead paragraph — slate-400 on dark background. */
export const heroLead = style({
  fontFamily: FONT_SANS,
  fontSize: '19px',
  color: '#94a3b8',
  maxWidth: '540px',
  lineHeight: '1.65',
  marginBottom: '40px',
});

/** Hero CTA button row. */
export const heroCta = style({
  display: 'flex',
  flexDirection: 'row',
  gap: '12px',
  alignItems: 'center',
  flexWrap: 'wrap',
});

/** Primary hero button — solid white on dark background. */
export const heroButtonPrimary = style({
  fontFamily: FONT_SANS,
  fontSize: '15px',
  fontWeight: '600',
  color: '#0f172a',
  background: '#f8fafc',
  borderWidth: 0,
  borderStyle: 'solid',
  borderRadius: '8px',
  paddingTop: '11px',
  paddingBottom: '11px',
  paddingLeft: '22px',
  paddingRight: '22px',
  cursor: 'pointer',
  appearance: 'none',
  textDecoration: 'none',
  lineHeight: '1.4',
  display: 'inline-flex',
  alignItems: 'center',
  transition: 'background 150ms ease',
  on: {
    hover: { background: '#e2e8f0' },
    focusVisible: { outline: '2px solid #60a5fa', outlineOffset: 3 },
  },
});

/** Secondary hero button — ghost/outline on dark. */
export const heroButtonSecondary = style({
  fontFamily: FONT_SANS,
  fontSize: '15px',
  fontWeight: '500',
  color: '#cbd5e1',
  background: 'rgba(255,255,255,0.06)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'rgba(255,255,255,0.15)',
  borderRadius: '8px',
  paddingTop: '11px',
  paddingBottom: '11px',
  paddingLeft: '22px',
  paddingRight: '22px',
  cursor: 'pointer',
  appearance: 'none',
  textDecoration: 'none',
  lineHeight: '1.4',
  display: 'inline-flex',
  alignItems: 'center',
  transition: 'background 150ms ease, border-color 150ms ease',
  on: {
    hover: { background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.25)' },
    focusVisible: { outline: '2px solid #60a5fa', outlineOffset: 3 },
  },
});

// ── Features strip (light, below hero) ───────────────────────────────────────

export const featuresStrip = style({
  background: '#ffffff',
  borderWidth: '0 0 1px 0',
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
  paddingTop: '80px',
  paddingBottom: '80px',
});

export const featuresGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: '48px',
  width: '100%',
  maxWidth: '1120px',
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
});

export const featureItem = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
});

/** Feature number/icon label — accent color, small mono. */
export const featureNumber = style({
  fontFamily: FONT_MONO,
  fontSize: '11px',
  fontWeight: '600',
  color: '#3b82f6',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  marginBottom: '4px',
});

export const featureTitle = style({
  fontFamily: FONT_SANS,
  fontSize: '17px',
  fontWeight: '700',
  color: '#0f172a',
  letterSpacing: '-0.01em',
});

export const featureBody = style({
  fontFamily: FONT_SANS,
  fontSize: '14px',
  color: '#64748b',
  lineHeight: '1.65',
});

// ── Code showcase strip ───────────────────────────────────────────────────────

export const installStrip = style({
  background: '#0f172a',
  paddingTop: '64px',
  paddingBottom: '64px',
});

export const installInner = style({
  width: '100%',
  maxWidth: '640px',
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: '24px',
  paddingRight: '24px',
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  alignItems: 'center',
  textAlign: 'center',
});

export const installHeading = style({
  fontFamily: FONT_SANS,
  fontSize: '22px',
  fontWeight: '700',
  color: '#f1f5f9',
  letterSpacing: '-0.02em',
});

export const installCode = style({
  fontFamily: FONT_MONO,
  fontSize: '14px',
  color: '#7dd3fc',
  background: '#1e293b',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: '#334155',
  borderRadius: '10px',
  paddingLeft: '24px',
  paddingRight: '24px',
  paddingTop: '14px',
  paddingBottom: '14px',
  width: '100%',
  textAlign: 'left',
  whiteSpace: 'pre',
});

/** The namespace object — one import for the whole design system. */
export const ds = {
  appRoot, pageContainer, pageSection, pageBody, pageTitle, pageLead,
  sectionHeading, bodyText, metaText, inlineLink,
  navBar, navInner, brand, navLinks, navLinkItem, navActiveMark, navControls, navRight, themeToggle,
  searchRegion, searchInput, searchResults, searchResultItem, searchEmpty,
  footer, footerInner, footerText, skipLink,
  card, cardGrid, featureGrid,
  codeBlock, codeLabel, codeSurface, inlineCode,
  breadcrumbTrail, breadcrumbLink, breadcrumbCurrent,
  buttonPrimary, buttonSecondary, ctaRow,
  badge, alert, table,
  docsLayout, docsSidebar, linkList,
  heroSection, heroInner, heroEyebrow, heroTitle, heroLead, heroCta,
  heroButtonPrimary, heroButtonSecondary,
  featuresStrip, featuresGrid, featureItem, featureNumber, featureTitle, featureBody,
  installStrip, installInner, installHeading, installCode,
} as const;
