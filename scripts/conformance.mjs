// scripts/conformance.mjs — Build + run the conformance suite under jsdom to
// validate the checks are correct (react checks pass, chrome checks skip cleanly
// without the API). Run: node scripts/conformance.mjs
import { build } from 'vite';
import { JSDOM } from 'jsdom';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
try {
  Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
} catch { /* keep node navigator */ }
for (const k of ['HTMLElement', 'HTMLCanvasElement', 'Element', 'Node', 'Event', 'CustomEvent', 'getComputedStyle']) {
  if (window[k]) globalThis[k] = window[k];
}
globalThis.DOMMatrix = window.DOMMatrix || undefined; // absent is fine; checks guard it
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
window.matchMedia = window.matchMedia || globalThis.matchMedia;
window.__RHIC_STRICT__ = false;

const outDir = resolve('.conf-dist');
await build({
  logLevel: 'error',
  build: {
    ssr: 'scripts/conformance.jsx',
    outDir,
    rollupOptions: { output: { entryFileNames: 'conformance.mjs' } },
  },
  ssr: { noExternal: true },
});

const mod = await import(pathToFileURL(resolve(outDir, 'conformance.mjs')).href);
const reactFails = await mod.run((s) => console.log(s));
if (reactFails > 0) {
  console.error(`\n✗ ${reactFails} react check(s) failed under jsdom — the CHECK is broken, fix it.`);
  process.exit(1);
}
console.log('\n✓ react checks pass, chrome checks skip cleanly — suite is valid.');
process.exit(0);
