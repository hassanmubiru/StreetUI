/**
 * StreetUI styling — the deduplicated CSS rule registry (§15/§18).
 *
 * A single module-level registry maps a *style identity* (`s-<hash>`) to the CSS
 * rule text for that style. Registration is idempotent: registering the same
 * identity twice with identical content is a no-op, so 10,000 elements that share
 * a style produce exactly one rule (§18). The registry is keyed by identity —
 * **never** by node or element — so it holds only bounded rule strings and
 * unmounting nodes never strands state in it (§17 memory-leak avoidance).
 *
 * Ordering is deterministic (insertion order within fixed category bands), so
 * serialization is byte-stable across runs (§11/§16). An empty registry
 * serializes to the empty string, mirroring `renderHead` — so a route that
 * declares no styles emits no `<style>` block and stays byte-identical.
 */

/** Category bands fix the serialization order regardless of registration order. */
export type StyleBand = 'tokens' | 'base' | 'responsive' | 'state' | 'variant';

const BAND_ORDER: readonly StyleBand[] = ['tokens', 'base', 'responsive', 'state', 'variant'];

interface Entry {
  readonly id: string;
  readonly band: StyleBand;
  readonly css: string;
  /** Monotonic sequence to keep a stable, deterministic order within a band. */
  readonly seq: number;
}

/** A token identity's declared custom properties plus the CSS block declaring them. */
interface TokenDeclaration {
  readonly names: readonly string[];
  readonly css: string;
}

export class StyleRegistry {
  private readonly _entries = new Map<string, Entry>();
  private _seq = 0;

  /** True once the registry has adopted a server-emitted stylesheet (§12). */
  private _adopted = false;

  /**
   * Known design-token variables per token identity, e.g. `t-abc → ['--color-bg']`,
   * plus the CSS block that declared them.
   *
   * This catalog is deliberately **independent of `_entries`** and survives
   * `reset()`. `reset()` is documented as test isolation / per-process reset, but
   * token *references* (`var(--color-bg)`) are baked into style rules and survive
   * it — so clearing the declarations while refs remain would silently produce
   * unstyled output. Keeping the declarations lets {@link restoreTokenDeclarations}
   * put the token CSS back and {@link missingTokenReferences} diagnose any that
   * are genuinely absent (M18 C1/C3).
   */
  private readonly _tokenDeclarations = new Map<string, TokenDeclaration>();

  /** Fast membership view over every known token variable (rebuilt on insert). */
  private _tokenVariableSet: ReadonlySet<string> = new Set();

  /**
   * Record the CSS custom properties a token identity declares, and the CSS block
   * that declares them. Appends to the identity's existing set so partial
   * registrations accumulate; idempotent.
   */
  registerTokenVariables(id: string, names: Iterable<string>, css?: string): void {
    const existing = this._tokenDeclarations.get(id);
    const merged = new Set(existing?.names ?? []);
    for (const name of names) merged.add(name);
    this._tokenDeclarations.set(id, {
      names: [...merged],
      css: css ?? existing?.css ?? '',
    });
    const all = new Set(this._tokenVariableSet);
    for (const name of merged) all.add(name);
    this._tokenVariableSet = all;
  }

  /** Every token variable the registry has ever been told about (sorted). */
  get tokenVariables(): string[] {
    return [...this._tokenVariableSet].sort();
  }

  /**
   * Re-register token CSS that `reset()` cleared **for tokens the live rules
   * actually reference**. Returns the number of token blocks restored.
   *
   * This is the C3 repair: a `var(--color-bg)` reference is baked into a style
   * rule (and into the `tokens.ref` tree application code holds), and survives
   * `reset()`, but the token *declaration* does not. Re-registering the
   * declaration from the catalog means a post-reset `style({ color: tokens.… })`
   * still serializes `:root{--color-bg:#fff;}`, so SSR never emits dangling
   * references. Only referenced tokens are restored, so an empty registry stays
   * empty (the byte-identity guarantee).
   *
   * Called automatically by {@link serializeCSS}; callers do not need to.
   */
  restoreReferencedTokenDeclarations(): number {
    if (this._tokenDeclarations.size === 0) return 0;
    const referenced = new Set<string>();
    const refRe = /var\(\s*(--[A-Za-z0-9_-]+)/g;
    let m: RegExpExecArray | null;
    for (const e of this._entries.values()) {
      refRe.lastIndex = 0;
      while ((m = refRe.exec(e.css)) !== null) {
        if (this._tokenVariableSet.has(m[1]!)) referenced.add(m[1]!);
      }
    }
    if (referenced.size === 0) return 0;

    let restored = 0;
    for (const [id, decl] of this._tokenDeclarations) {
      if (this._entries.has(id) || decl.css.length === 0) continue;
      if (!decl.names.some((name) => referenced.has(name))) continue;
      this._entries.set(id, { id, band: 'tokens', css: decl.css, seq: this._seq++ });
      restored++;
    }
    return restored;
  }

  /**
   * Token variables referenced by `var(--…)` in `stylesheet` that this registry
   * knows about but the stylesheet does not declare. Application-owned variables
   * that were never registered as tokens are ignored — only the framework's own
   * token surface is diagnosed.
   */
  missingTokenReferences(stylesheet: string = this.serializeCSS()): string[] {
    if (this._tokenVariableSet.size === 0) return [];
    const declared = new Set<string>();
    const declRe = /(--[A-Za-z0-9_-]+)\s*:/g;
    let m: RegExpExecArray | null;
    while ((m = declRe.exec(stylesheet)) !== null) declared.add(m[1]!);

    const referenced = new Set<string>();
    const refRe = /var\(\s*(--[A-Za-z0-9_-]+)/g;
    while ((m = refRe.exec(stylesheet)) !== null) {
      const name = m[1]!;
      if (this._tokenVariableSet.has(name)) referenced.add(name);
    }

    return [...referenced].filter((name) => !declared.has(name)).sort();
  }

  /**
   * Register (idempotently) the CSS for a style identity. Returns the identity so
   * callers can chain. Re-registering an existing id with the same css is a no-op;
   * with different css it keeps the first registration (identity is content-derived,
   * so this cannot happen for honest input and signals a hash collision if it does).
   */
  register(id: string, band: StyleBand, css: string): string {
    const existing = this._entries.get(id);
    if (existing !== undefined) return id;
    this._entries.set(id, { id, band, css, seq: this._seq++ });
    return id;
  }

  /** Whether an identity is already present (server-adopted or locally registered). */
  has(id: string): boolean {
    return this._entries.has(id);
  }

  /** Number of distinct rules held (bounded by source diversity, not instances). */
  get size(): number {
    return this._entries.size;
  }

  /**
   * Seed the registry from identities a server stylesheet already shipped (§12).
   * We only need the *keys* to avoid re-emitting duplicates; the rule text is
   * already in the adopted `<style>` element, so a placeholder css is stored.
   */
  adoptServerIdentities(ids: Iterable<string>): void {
    for (const id of ids) {
      if (!this._entries.has(id)) {
        this._entries.set(id, { id, band: 'base', css: '', seq: this._seq++ });
      }
    }
    this._adopted = true;
  }

  get adopted(): boolean {
    return this._adopted;
  }

  /** Serialize all rules to a single CSS string in deterministic band order. */
  serializeCSS(): string {
    // A reset clears token declarations but application code still holds the
    // `var(--…)` refs and re-registers referencing rules; put the declarations
    // back first so serialization never yields dangling references (M18 C3).
    this.restoreReferencedTokenDeclarations();
    if (this._entries.size === 0) return '';
    const byBand: Record<StyleBand, Entry[]> = {
      tokens: [], base: [], responsive: [], state: [], variant: [],
    };
    for (const e of this._entries.values()) {
      if (e.css.length > 0) byBand[e.band].push(e);
    }
    let out = '';
    for (const band of BAND_ORDER) {
      const list = byBand[band].sort((a, b) => a.seq - b.seq);
      for (const e of list) out += e.css;
    }
    return out;
  }

  /** The ordered list of identities present (for the `data-streetui-css-keys` attr). */
  identities(): string[] {
    return [...this._entries.values()].sort((a, b) => a.seq - b.seq).map((e) => e.id);
  }

  /** Clear everything — test isolation and per-process reset only. */
  reset(): void {
    this._entries.clear();
    this._seq = 0;
    this._adopted = false;
    // The token-variable catalog deliberately survives: reset() is test
    // isolation for *rules*, but application code still holds `var(--…)` refs,
    // and dropping the catalog would make those references unrestorable (C3).
  }

  /**
   * Also forget the token-variable catalog. `reset()` preserves it on purpose
   * (so token CSS can be restored after a rule reset); tests that need a truly
   * blank registry — e.g. to assert a missing-token diagnostic — call this too.
   */
  resetTokenCatalog(): void {
    this._tokenDeclarations.clear();
    this._tokenVariableSet = new Set();
  }
}

/**
 * The process-wide registry instance. Because consuming packages (`dsl` authoring
 * and `renderer` SSR) both resolve `@streetui/core` to the *same* module, they
 * share this one instance — the authoring side registers rules and the SSR side
 * serializes them, with no cross-package plumbing.
 */
export const styleRegistry = new StyleRegistry();
