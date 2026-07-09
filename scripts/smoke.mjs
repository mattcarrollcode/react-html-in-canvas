// scripts/smoke.mjs — Build the SSR smoke entry with Vite (so React CJS interop,
// JSX, styled-components, three, etc. all resolve exactly like the app), set up a
// jsdom browser environment, then render every registered page to a string. This
// catches runtime render crashes the plain build can't (throw-in-render, bad
// refs, undefined imports at render time). The HTML-in-Canvas API is absent, so
// this exercises every page's DOM-fallback path — the same thing stable Chrome
// shows. Run: node scripts/smoke.mjs
import { build } from 'vite';
import { JSDOM } from 'jsdom';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// --- jsdom browser env BEFORE loading the bundle. ---
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
try {
  Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
} catch { /* keep Node navigator */ }
for (const k of [
  'HTMLElement', 'HTMLCanvasElement', 'Element', 'Node', 'CSSStyleDeclaration',
  'Event', 'CustomEvent', 'getComputedStyle',
]) {
  if (window[k]) globalThis[k] = typeof window[k] === 'function' ? window[k].bind?.(window) ?? window[k] : window[k];
}
globalThis.DOMMatrix = window.DOMMatrix || class DOMMatrix { toString() { return 'matrix(1,0,0,1,0,0)'; } };
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
window.matchMedia = window.matchMedia || globalThis.matchMedia;
class RO { observe() {} unobserve() {} disconnect() {} }
class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
globalThis.ResizeObserver = window.ResizeObserver = RO;
globalThis.IntersectionObserver = window.IntersectionObserver = IO;
window.HTMLCanvasElement.prototype.getContext = () => null;
window.__RHIC_STRICT__ = false;

// --- Build the SSR bundle. ---
const outDir = resolve('.smoke-dist');
await build({
  logLevel: 'error',
  build: {
    ssr: 'scripts/ssrSmoke.jsx',
    outDir,
    rollupOptions: { output: { entryFileNames: 'ssrSmoke.mjs' } },
    // Bundle deps so the output is self-contained under jsdom.
    ssrEmitAssets: false,
  },
  ssr: { noExternal: true },
});

const mod = await import(pathToFileURL(resolve(outDir, 'ssrSmoke.mjs')).href);
const failures = await mod.run((s) => console.log(s));
process.exit(failures ? 1 : 0);
