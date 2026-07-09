// scripts/mount.mjs — Build the mount-test entry with Vite, set up jsdom, and
// MOUNT every page with effects to catch runtime render loops (React #185) that
// the SSR smoke test misses. Run: node scripts/mount.mjs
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
globalThis.DOMMatrix = window.DOMMatrix || class DOMMatrix { toString() { return 'matrix(1,0,0,1,0,0)'; } };
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.queueMicrotask = queueMicrotask;
globalThis.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
window.matchMedia = window.matchMedia || globalThis.matchMedia;
class RO { observe() {} unobserve() {} disconnect() {} }
class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
globalThis.ResizeObserver = window.ResizeObserver = RO;
globalThis.IntersectionObserver = window.IntersectionObserver = IO;
// R3F's renderer touches window.screen; jsdom may leave it undefined or
// read-only. Define a stub on globalThis without fighting jsdom's getter.
try {
  const scr = window.screen && window.screen.width ? window.screen
    : { width: 1400, height: 900, availWidth: 1400, availHeight: 900 };
  Object.defineProperty(globalThis, 'screen', { value: scr, configurable: true });
} catch { /* best effort */ }
// Minimal 2D context stub so canvas-using pages don't null-crash on mount.
window.HTMLCanvasElement.prototype.getContext = function () {
  return {
    reset() {}, setTransform() {}, clearRect() {}, fillRect() {}, fillText() {},
    beginPath() {}, arc() {}, fill() {}, moveTo() {}, arcTo() {}, closePath() {},
    createLinearGradient() { return { addColorStop() {} }; },
    getBoundingClientRect() { return { width: 0, height: 0 }; },
    set fillStyle(v) {}, set font(v) {}, set globalAlpha(v) {}, set textAlign(v) {},
  };
};
window.__RHIC_STRICT__ = false;
// Not using act(), so we don't set IS_REACT_ACT_ENVIRONMENT (avoids warnings).

const outDir = resolve('.mount-dist');
await build({
  logLevel: 'error',
  build: {
    ssr: 'scripts/mountTest.jsx',
    outDir,
    rollupOptions: { output: { entryFileNames: 'mountTest.mjs' } },
  },
  ssr: { noExternal: true },
});

const mod = await import(pathToFileURL(resolve(outDir, 'mountTest.mjs')).href);
const failures = await mod.run((s) => console.log(s));
process.exit(failures ? 1 : 0);
