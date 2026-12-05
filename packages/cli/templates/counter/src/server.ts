/**
 * Server entry. The StreetUI CLI bundles this for Node and calls `render` for
 * every non-asset request, embedding a state snapshot for hydration.
 */

import { renderToString, renderStyles, serializeState } from '@streetui/renderer';
import { createState, compileApp, snapshot, STATE_KEY } from './app.js';

export interface RenderRequest {
  readonly url: string;
}
export interface RenderResult {
  readonly html: string;
}

export function render(_request: RenderRequest): RenderResult {
  const state = createState();
  const compiled = compileApp(state);
  const body = renderToString(compiled);
  const island = serializeState({ [STATE_KEY]: snapshot(state) });
  // The single managed <style data-streetui-css> block ('' when no styles
  // are registered). Placed before the app scripts so tokens apply on paint.
  const styles = renderStyles();

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>__PROJECT_NAME__</title>',
    '<link rel="stylesheet" href="/styles.css" />',
    styles,
    '</head>',
    '<body>',
    `<div id="app">${body}</div>`,
    island,
    '</body>',
    '</html>',
  ].join('\n');

  return { html };
}
