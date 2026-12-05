/**
 * StreetUI DSL type system.
 * All builder callbacks and option shapes live here.
 */

import type { Signal, ReadonlySignal, Resource } from '@streetui/state';
import type { ComponentDefinition } from './component.js';
import type { TransitionConfig } from './transition.js';
import type { HeadMetadata } from './head.js';

// A bound value can be a literal or a reactive signal
export type Bindable<T> = T | ReadonlySignal<T> | Signal<T>;

// Text-like sinks (heading/text/button label/link label) render their value by
// stringifying it at the presentation boundary, so they accept any primitive
// that has a meaningful string form — and reactive sources of those. A mutable
// `Signal<number>` is accepted because it is assignable to `ReadonlySignal<TextValue>`.
export type TextValue = string | number | boolean;
export type BindableText = TextValue | ReadonlySignal<TextValue>;

/**
 * Accessibility options shared by every element builder.
 *
 * These map to standard HTML/ARIA attributes and flow straight through to the
 * DOM via the renderer's generic attribute pass — there is no separate ARIA
 * abstraction to keep in sync. Prefer semantic HTML (button/a/input/etc.) and
 * only reach for these when semantics alone are insufficient. `id` (already
 * present on each option type) combined with the deterministic `a11yIds()`
 * helper in `@streetui/core` is how label/description/title associations are
 * wired in an SSR/hydration-safe way.
 */
export interface A11yOptions {
  /** ARIA role (e.g. 'dialog', 'alert', 'status', 'navigation'). */
  readonly role?: string | undefined;
  /** tabindex value. Use 0 to make an element focusable, -1 to remove from tab order. */
  readonly tabIndex?: number | undefined;
  /** aria-label — an accessible name when no visible label element exists. */
  readonly ariaLabel?: string | undefined;
  /** aria-labelledby — id(s) of the element(s) that label this one. */
  readonly ariaLabelledBy?: string | undefined;
  /** aria-describedby — id(s) of the element(s) that describe this one. */
  readonly ariaDescribedBy?: string | undefined;
  /** aria-expanded — for disclosure widgets (rendered as the string "true"/"false"). */
  readonly ariaExpanded?: boolean | undefined;
  /** aria-controls — id of the element this one controls. */
  readonly ariaControls?: string | undefined;
  /** aria-hidden — hide decorative content from assistive tech. */
  readonly ariaHidden?: boolean | undefined;
  /** aria-live — announce dynamic changes ('polite' | 'assertive' | 'off'). */
  readonly ariaLive?: 'off' | 'polite' | 'assertive' | undefined;
  /** aria-current — mark the current item in a set (e.g. 'page' for active nav). */
  readonly ariaCurrent?: boolean | 'page' | 'step' | 'location' | 'date' | 'time' | undefined;
  /** aria-invalid — mark a form field as failing validation. */
  readonly ariaInvalid?: boolean | undefined;
  /** aria-required — mark a form field as required. */
  readonly ariaRequired?: boolean | undefined;
  /** aria-modal — mark a dialog as modal (content outside is inert to AT). */
  readonly ariaModal?: boolean | undefined;
  /** aria-owns — id(s) of elements owned by this one when the DOM can't express it. */
  readonly ariaOwns?: string | undefined;
  /** aria-activedescendant — id of the active option in a composite widget (menu/listbox/combobox). */
  readonly ariaActiveDescendant?: string | undefined;
  /** aria-haspopup — the element opens a popup ('menu' | 'listbox' | 'dialog' | 'grid' | 'tree' | true). */
  readonly ariaHasPopup?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog' | undefined;
  /** aria-selected — selection state within a composite widget. */
  readonly ariaSelected?: boolean | undefined;
}

export interface TextOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
}

export interface HeadingOptions extends TextOptions {
  readonly level?: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
}

export interface ButtonOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly onClick?: (() => void) | undefined;
}

export interface InputOptionsBase extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'search' | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly onChange?: ((value: string) => void) | undefined;
  /**
   * The control's `name`, submitted with the form's data. Without it the field
   * never participates in native `FormData`, browser autofill, or password
   * managers — the browser has no key to file the value under.
   */
  readonly name?: string | undefined;
  /**
   * Mark the field as required for native constraint validation. Emitted as the
   * `required` boolean attribute; it does not replace `@streetui/forms`
   * validation, which owns error messaging.
   */
  readonly required?: boolean | undefined;
  /** `autocomplete` hint, e.g. `'email'`, `'current-password'`, `'off'`. */
  readonly autoComplete?: string | undefined;
  /** Minimum value for `type: 'number'` (and date-like types). */
  readonly min?: string | number | undefined;
  /** Maximum value for `type: 'number'` (and date-like types). */
  readonly max?: string | number | undefined;
  /** Granularity for `type: 'number'`, e.g. `1` or `'0.01'`. */
  readonly step?: string | number | undefined;
  /** Virtual-keyboard hint, emitted as the `inputmode` attribute. */
  readonly inputMode?:
    | 'none' | 'text' | 'decimal' | 'numeric' | 'tel' | 'url' | 'email' | 'search'
    | undefined;
}

/**
 * Explicitly-controlled input: supply `value` and/or `onInput` yourself.
 * `bind` is disallowed here (typed as `never`) so a two-way `bind` can never be
 * combined with manual `value`/`onInput` wiring — the ambiguity is rejected by
 * the type checker rather than resolved silently at runtime.
 */
export interface ControlledInputOptions extends InputOptionsBase {
  readonly value?: Bindable<string> | undefined;
  readonly onInput?: ((value: string) => void) | undefined;
  readonly bind?: never;
}

/**
 * Two-way bound input: `bind` expands to `value` (read) + an input handler that
 * writes the field value back into the signal. Manual `value`/`onInput` are
 * disallowed here to keep the binding unambiguous.
 */
export interface BoundInputOptions extends InputOptionsBase {
  readonly bind: Signal<string>;
  readonly value?: never;
  readonly onInput?: never;
}

export type InputOptions = ControlledInputOptions | BoundInputOptions;

/**
 * Multi-line text entry. Rendered as a native `<textarea>`. The value is the
 * element's **text content**, never a `value` attribute (which is invalid for
 * `<textarea>`): the mount branch writes it as text and re-asserts the `.value`
 * property so live state matches. Like `ControlledInputOptions`, there is no
 * two-way `bind` — supply `value` plus `onChange` and write back yourself.
 */
export interface TextareaOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly rows?: number | undefined;
  readonly cols?: number | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly autoComplete?: string | undefined;
  readonly maxLength?: number | undefined;
  readonly value?: Bindable<string> | undefined;
  readonly onChange?: ((value: string) => void) | undefined;
}

/**
 * Native `<select>`. Its choices are **child `option()` nodes** (built through
 * the `SelectDSL` callback), not an options prop array — so each option is a
 * graph node rendered through the normal mount/hydrate/SSR pipeline. `value`
 * may be a `string` (single select) or `string[]` (when `multiple` is set).
 */
export interface SelectOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly multiple?: boolean | undefined;
  readonly size?: number | undefined;
  readonly value?: Bindable<string | string[]> | undefined;
  readonly onChange?: ((value: string | string[]) => void) | undefined;
}

/** Native `<option>`. `value` is required; the label is the option's text. */
export interface OptionOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly value: string;
  readonly disabled?: boolean | undefined;
  readonly selected?: boolean | undefined;
}

/**
 * Shared options for `checkbox()` and `radio()`. Both take a visible `label`
 * so the control has an accessible name without id juggling; internally they
 * render `<label><input type=…><span>label</span></label>` — one composite
 * builder emitting a `label` node with an `input` child plus a text child.
 */
export interface ChoiceOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly value?: string | undefined;
  readonly checked?: Bindable<boolean> | undefined;
  readonly disabled?: Bindable<boolean> | undefined;
  readonly required?: boolean | undefined;
  readonly onChange?: ((checked: boolean) => void) | undefined;
}

/** Options for `label()` — a native `<label>` (text form or builder form). */
export interface LabelOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly for?: string | undefined;
}

/** Builder form of `label()` — fills the label with arbitrary child content. */
export type LabelBuilder = (label: LabelDSL) => void;

/** Content accepted by `label()`: bare text (or a signal) or a child builder. */
export type LabelTarget = BindableText | LabelBuilder;

export interface LinkOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly href: string;
  readonly external?: boolean | undefined;
  readonly onClick?: (() => void) | undefined;
}

export interface ImageOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly src: string;
  readonly alt: string;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

/**
 * Options for the `code` leaf — a semantic preformatted code block that renders
 * as `<pre><code>…</code></pre>` with the source escaped at the renderer
 * boundary (no raw-HTML injection). An optional `language` hint is emitted as a
 * `data-language` attribute on the outer `<pre>` for styling / highlighting
 * hooks; it is purely declarative and never parsed or executed by the
 * framework.
 */
export interface CodeOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly language?: string | undefined;
}

export interface ContainerOptions extends A11yOptions {
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly key?: string | undefined;
  /**
   * Enter/leave transition for this element (§2). CSS class-based and
   * browser-only: on the server it is ignored (deterministic SSR output). The
   * enter animation runs when the element is added by a reactive `when`/`listOf`
   * change (or on initial mount when `appear` is set); the leave animation runs
   * before the element is removed and disposed — the reconciler defers teardown
   * until the transition completes.
   */
  readonly transition?: TransitionConfig | undefined;
}

export interface SectionOptions extends ContainerOptions {}
export interface FormOptions extends ContainerOptions {
  readonly onSubmit?: ((e: Event) => void) | undefined;
}
export interface ListOptions extends ContainerOptions {
  /**
   * Enter/leave transition applied to each list item (§7). Preserves keyed
   * identity: reordering reuses items (no leave/enter), append/prepend enter,
   * remove leaves before disposal, and a removed key that reappears mid-leave is
   * reclaimed (leave→enter). `transition` (inherited) applies to the list
   * container itself; `itemTransition` applies to its rows.
   */
  readonly itemTransition?: TransitionConfig | undefined;
}

/** Options for `when()` (§2 conditional transitions). */
export interface WhenOptions {
  /** Transition applied to the active branch as it mounts/unmounts. */
  readonly transition?: TransitionConfig | undefined;
  /** Also animate the branch present on the initial mount (appear). */
  readonly appear?: boolean | undefined;
}

/** Options for a plain portal (mount children into `document.body`). */
export interface PortalOptions extends ContainerOptions {}

/**
 * Options shared by every overlay (dialog/popover/tooltip/dropdown/toast).
 *
 * An overlay is a portal + a reactive `when(open, …)` panel + focus/keyboard
 * behavior. `open` drives visibility; the framework never mutates it — closing
 * is cooperative: `onClose` fires on Escape (when `closeOnEscape`) and the app
 * flips its own `open` signal there. Per-kind defaults (role, modality, focus,
 * escape, restore) apply unless overridden here.
 */
export interface OverlayOptions extends ContainerOptions {
  /** Reactive open/visibility state. When it flips, the panel mounts/unmounts. */
  readonly open: Bindable<boolean>;
  /** Requested-close callback (fired on Escape when `closeOnEscape`). Flip `open` here. */
  readonly onClose?: (() => void) | undefined;
  /** Restore focus to the previously-focused element on close. Default: per-kind. */
  readonly restoreFocus?: boolean | undefined;
  /** id of the element to focus first when the overlay opens (else first focusable). */
  readonly initialFocusId?: string | undefined;
  /** Escape key invokes `onClose`. Default: per-kind. */
  readonly closeOnEscape?: boolean | undefined;
}

// Builder callback types
export type SectionBuilder = (section: SectionDSL) => void;
export type ContainerBuilder = (container: ContainerDSL) => void;
export type PageBuilder = (page: PageDSL) => void;
export type FormBuilder = (form: FormDSL) => void;
export type ListBuilder = (list: ListDSL) => void;
export type SelectBuilder = (select: SelectDSL) => void;

/** A reactive source of error state (e.g. `resource.error`). `null`/`undefined` means "no error". */
export type ErrorSource = ReadonlySignal<unknown>;

/** Fallback UI builder — receives the current error and a `retry` callback. */
export type ErrorFallbackBuilder = (
  fallback: ContainerDSL,
  error: unknown,
  retry: () => void,
) => void;

export interface ErrorBoundaryOptions {
  /** Renders when the boundary is in an error state. */
  readonly fallback: ErrorFallbackBuilder;
  /**
   * Reactive error source(s) to observe — typically a resource's `error` signal.
   * When any becomes non-null, the fallback replaces the body.
   */
  readonly source?: ErrorSource | ReadonlyArray<ErrorSource> | undefined;
  /** Invoked by the fallback's `retry()`, before the body is re-attempted (e.g. `resource.refetch`). */
  readonly onRetry?: (() => void) | undefined;
  /**
   * Error-reporting hook (§6/§7). Called with the current error each time the
   * boundary ENTERS its error state (i.e. when the fallback mounts), including
   * on a re-entry after a failed retry. Use it to forward the error to a
   * production diagnostics sink. It observes only — it never changes the
   * boundary's behavior, and receives the same `unknown` error the fallback
   * sees (no sensitive framework internals are injected).
   */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/**
 * Branch builders for {@link ContainerDSL.asyncBoundary} — the loading / error /
 * success states of a {@link Resource}. This is deliberately NOT a new async
 * system: it is thin sugar over the existing `resource` state machine and
 * `when()`. Exactly one branch is live at a time, chosen by the resource's
 * reactive `status`/`data` (error takes precedence, then resolved data, then
 * loading), so mounting/unmounting and cleanup all reuse the conditional
 * machinery. Branch signature mirrors `errorBoundary`'s fallback: the content
 * scope comes first.
 */
export interface AsyncBoundaryBranches<T> {
  /** Shown while the resource is idle or performing its first load (no data yet). */
  readonly loading?: ((content: ContainerDSL) => void) | undefined;
  /**
   * Shown while the resource is in its error state. Receives the current error
   * and a `retry()` that re-runs the loader (a thin wrapper over `refetch`).
   */
  readonly error?: ((content: ContainerDSL, error: unknown, retry: () => void) => void) | undefined;
  /**
   * Shown once the resource has data (including while a refetch keeps the old
   * value visible). Receives the data as a `ReadonlySignal<T>` so the branch can
   * bind it reactively and update in place without remounting.
   */
  readonly success: (content: ContainerDSL, data: ReadonlySignal<T>) => void;
}

// ── Interfaces for each DSL scope ─────────────────────────────────────────────

export interface ContentDSL {
  heading(text: BindableText, options?: HeadingOptions): void;
  text(content: BindableText, options?: TextOptions): void;
  button(label: BindableText, options?: ButtonOptions): void;
  input(options?: InputOptions): void;
  image(options: ImageOptions): void;
  link(label: BindableText, options: LinkOptions): void;
  /**
   * Preformatted code block rendering as `<pre><code>…</code></pre>`. The source
   * is escaped at the renderer boundary (never injected as raw HTML), whitespace
   * is preserved by the semantic `<pre>`, and an optional `language` hint is
   * emitted as `data-language` on the `<pre>`. SSR- and hydration-safe; reuses
   * the same text binding/escaping machinery as `text`.
   */
  code(source: BindableText, options?: CodeOptions): void;
  /**
   * Multi-line text control rendering as a native `<textarea>`. The value is
   * written as element text (not a `value="…"` attribute) and re-asserted as the
   * live `.value` property. Controlled-only: pair `value` with `onChange`.
   */
  textarea(options?: TextareaOptions): void;
  /**
   * Native `<select>`. Choices are child `option()` nodes built in `builder`, so
   * each option participates in SSR/hydration like any other node. `value` is a
   * `string[]` when `multiple` is set, otherwise a `string`.
   */
  select(builder: SelectBuilder, options?: SelectOptions): void;
  /**
   * Checkbox with a visible `label`. Emits a composite `<label><input
   * type="checkbox"><span>label</span></label>` so the accessible name is
   * associative without id juggling. `onChange` receives the `boolean` state.
   */
  choice(label: BindableText, options?: ChoiceOptions): void;
  /** Radio button with a visible `label`. Same composite as `choice()`. */
  radio(label: BindableText, options?: ChoiceOptions): void;
  /**
   * Native `<label>`. Two forms, disambiguated by the content's type:
   * `label('Email', opts)` renders bare label text; `label((l) => l.input(…),
   * opts)` fills the label with child nodes. Use `for` to associate with a
   * control by id, or rely on nesting.
   */
  label(content: LabelTarget, options?: LabelOptions): void;
}

/** Scope for `select()`'s child builder — a content scope plus `option()`. */
export interface SelectDSL extends ContentDSL {
  /** One `<option>`; `value` is required, the label is the option's text. */
  option(label: BindableText, options?: OptionOptions): void;
}

/** Scope for the builder form of `label()` — arbitrary child content. */
export interface LabelDSL extends ContainerDSL {}

export interface ContainerDSL extends ContentDSL {
  section(key: string, builder: SectionBuilder, options?: SectionOptions): void;
  container(key: string, builder: ContainerBuilder, options?: ContainerOptions): void;
  list(key: string, builder: ListBuilder, options?: ListOptions): void;
  /**
   * Reactive list driven by a Signal<T[]>.
   * When the signal value changes, the list is reconciled against the new items.
   * The renderItem callback receives each item and a ContentDSL to build children.
   */
  listOf<T>(
    key: string,
    items: Signal<T[]> | ReadonlySignal<T[]>,
    renderItem: (item: T, index: number, content: ContentDSL) => void,
    options?: ListOptions,
  ): void;
  form(key: string, builder: FormBuilder, options?: FormOptions): void;
  /**
   * Conditionally render a subtree based on a boolean condition.
   * When `condition` is a signal, the subtree is mounted/unmounted reactively as
   * the value flips. When true the `builder` subtree is shown; when false it is
   * removed (and its handlers/subscriptions torn down). An optional `elseBuilder`
   * renders while the condition is false. Compiles into the same reactive
   * reconciliation machinery as `listOf` — there is no separate render path.
   */
  when(
    condition: Bindable<boolean>,
    builder: ContainerBuilder,
    elseBuilder?: ContainerBuilder,
    options?: WhenOptions,
  ): void;
  /**
   * Render `builder`, but swap to `options.fallback` when the boundary enters an
   * error state. A boundary enters that state when (a) any observed `source`
   * signal (e.g. a `resource.error`) becomes non-null, or (b) the body builder
   * throws synchronously while building. The fallback receives the current error
   * and a `retry()` callback (which clears the local error, runs `onRetry`, and
   * re-attempts the body). Reuses the same reactive `when()` machinery, so its
   * subtree — and all handlers/subscriptions within it — are torn down on
   * removal. It does NOT trap arbitrary global errors; errors remain observable.
   */
  errorBoundary(
    id: string,
    builder: ContainerBuilder,
    options: ErrorBoundaryOptions,
  ): void;
  /**
   * Render the loading / error / success states of an async {@link Resource}
   * (§4). This is sugar over the existing `resource` state machine and `when()`
   * — NOT a second async system and NOT a literal port of React Suspense. It
   * renders exactly one branch at a time based on the resource's reactive state:
   * the `error` branch while `status === 'error'` (with a `retry()` that calls
   * `refetch`), otherwise the `success` branch once data is present (data passed
   * as a `ReadonlySignal<T>` so it updates in place, and stays visible while a
   * refetch is in flight), otherwise the `loading` branch. Because it is built
   * from `when()`, SSR renders whichever branch matches the resource's current
   * (peeked) state — so a server that awaits the resource before serializing
   * emits the resolved `success` branch, and hydration (seeded via the
   * resource's `initialData`) reuses it with no duplicate work. Resource
   * cleanup/cancellation is the resource's own concern (pass its `dispose` to
   * the owning scope's `onCleanup`, e.g. a component's `ctx.onCleanup`).
   */
  asyncBoundary<T>(
    key: string,
    resource: Resource<T>,
    branches: AsyncBoundaryBranches<T>,
  ): void;
  /**
   * Render `builder`'s subtree into `document.body` instead of inline at this
   * position (a neutral inline anchor is left behind). On the server there is no
   * body, so the content renders inline; hydration relocates it to a body
   * container to match the browser. Use for content that must escape overflow/
   * stacking contexts (overlays, toasts). Cleanup removes the body container.
   */
  portal(key: string, builder: ContainerBuilder, options?: PortalOptions): void;
  /**
   * Modal dialog: portal + `when(open, …)` panel with `role="dialog"`,
   * `aria-modal="true"`, focus trap + containment, Escape-to-close, and focus
   * restore on close. `builder` fills the dialog panel.
   */
  dialog(key: string, options: OverlayOptions, builder: ContainerBuilder): void;
  /**
   * Non-modal popover: portal + `when(open, …)` panel with `role="dialog"`.
   * Moves focus into the panel on open and restores it on close, but does not
   * trap or contain focus. Escape closes by default.
   */
  popover(key: string, options: OverlayOptions, builder: ContainerBuilder): void;
  /**
   * Tooltip: portal + `when(open, …)` panel with `role="tooltip"`. Non-modal
   * and does not steal focus (tooltips describe another element); no Escape
   * handling by default.
   */
  tooltip(key: string, options: OverlayOptions, builder: ContainerBuilder): void;
  /**
   * Dropdown menu: portal + `when(open, …)` panel with `role="menu"`. Non-modal;
   * moves focus into the menu on open, Escape closes, focus restored on close.
   */
  dropdown(key: string, options: OverlayOptions, builder: ContainerBuilder): void;
  /**
   * Toast: portal + `when(open, …)` panel with `role="status"` and
   * `aria-live="polite"`. Non-modal and never steals focus; no Escape handling.
   */
  toast(key: string, options: OverlayOptions, builder: ContainerBuilder): void;
  /**
   * Instantiate a reusable `component()` at this position (§3–§9). Creates a
   * `'component'` node (rendered as a `<div>` wrapper), runs the definition's
   * `setup(props, ctx)` synchronously to obtain its render function, and fills
   * the component's own container scope with it. Any `ctx.effect`/`ctx.onCleanup`
   * registered by the setup is torn down automatically when the component leaves
   * the graph. `props` are strongly typed by the definition's generic; pass
   * `Signal` props for fine-grained updates that do NOT re-run `setup` (§13).
   * The optional `children` builder is rendered wherever the component calls
   * `ctx.renderChildren` (§6 native child composition).
   */
  component<P>(
    key: string,
    def: ComponentDefinition<P>,
    props: P,
    children?: ContainerBuilder,
  ): void;
  /**
   * Declare document metadata (§1–§3): title, meta, link, canonical, Open Graph,
   * Twitter/X, robots, theme-color, favicon. Renders nothing visible at this
   * position (a neutral empty anchor); the framework applies the metadata to
   * `document.head` on the browser and emits it via `renderHead()` on the
   * server. Several `head()` calls compose — an app-level default, a route-level
   * `head()`, and a component-level `head()` are merged and, per metadata key,
   * the last declared (deepest/latest in document order) wins. Removing a
   * `head()` node (route change / component unmount) re-exposes the previously
   * shadowed value, and server tags are adopted on hydration without duplication.
   */
  head(metadata: HeadMetadata): void;
}

export interface SectionDSL extends ContainerDSL {}
export interface FormDSL extends ContainerDSL {}

export interface ListDSL extends ContentDSL {
  item(key: string, builder: ContainerBuilder, options?: ContainerOptions): void;
}

export interface PageDSL extends ContainerDSL {}

export interface AppDSL {
  page(key: string, builder: PageBuilder): void;
}
