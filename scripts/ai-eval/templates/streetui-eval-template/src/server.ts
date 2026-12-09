import { ServerDOMAdapter, renderToString } from 'streetui/server';
import { compiled } from './app';

const html = renderToString(compiled);
console.log(html);
