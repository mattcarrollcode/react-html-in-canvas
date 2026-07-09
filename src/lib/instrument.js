// instrument.js — Tiny observable counter/metric store shared by every test
// page and the on-screen Instruments overlay. No external state lib; just a
// Map + subscriber set with a React hook.
//
// Usage in a test page:
//   const m = useInstruments();
//   m.inc('paint');                 // bump a counter
//   m.set('dpr', window.devicePixelRatio);
//   m.mark('click');                // timestamp; pair with m.measure('click','pixel')
//
// The overlay renders whatever keys exist, so pages are free to invent metrics.

import { useSyncExternalStore, useEffect } from 'react';

function createStore() {
  const values = new Map();
  const marks = new Map();
  const subs = new Set();
  let snapshot = {};

  function rebuild() {
    snapshot = Object.fromEntries(values);
  }

  function emit() {
    rebuild();
    for (const fn of subs) fn();
  }

  const api = {
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    getSnapshot() {
      return snapshot;
    },
    set(key, val) {
      values.set(key, val);
      emit();
    },
    inc(key, by = 1) {
      values.set(key, (values.get(key) || 0) + by);
      emit();
    },
    get(key) {
      return values.get(key);
    },
    reset() {
      values.clear();
      marks.clear();
      emit();
    },
    // Timing helpers. mark() stores a high-res timestamp; measure() records the
    // delta into a metric key and returns it (ms, 2dp).
    mark(name) {
      marks.set(name, performance.now());
    },
    measure(fromMark, intoKey) {
      const t0 = marks.get(fromMark);
      if (t0 == null) return null;
      const dt = Math.round((performance.now() - t0) * 100) / 100;
      values.set(intoKey ?? `${fromMark}_ms`, dt);
      emit();
      return dt;
    },
  };
  rebuild();
  return api;
}

// One global store per page load. Pages get their own scope by key-prefixing if
// they wish, but a single store keeps the overlay simple.
export const instruments = createStore();

// Expose the live store to automated test runners (Playwright/CDP) and manual
// console poking. Harmless in production; read-only in spirit.
if (typeof window !== 'undefined') {
  window.__RHIC_INSTRUMENTS__ = instruments;
}

// Writer handle for pages. IMPORTANT: this does NOT subscribe to the store.
// Pages call useInstruments() only to record metrics (m.inc/set/mark). If it
// subscribed, every metric write (e.g. inc('commit') in a commit effect) would
// re-render the page, which re-commits, which writes again → infinite loop
// (React error #185). Only the read-only overlay hook below subscribes.
export function useInstruments() {
  return instruments;
}

// Read-only, SUBSCRIBING hook — for the metrics overlay only. This is the sole
// place that should re-render when metrics change.
export function useInstrumentSnapshot() {
  return useSyncExternalStore(
    instruments.subscribe,
    instruments.getSnapshot,
    instruments.getSnapshot,
  );
}

// A rolling FPS meter (for animation tests). Pass enabled=false to pause.
export function useFpsMeter(enabled = true) {
  const m = useInstruments();
  useEffect(() => {
    if (!enabled) return undefined;
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now) => {
      frames++;
      if (now - last >= 500) {
        m.set('fps', Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled, m]);
}
