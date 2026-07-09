// scripts/mountTest.jsx — SSR-bundled entry that MOUNTS pages with effects (via
// react-dom/client) in jsdom, so it catches runtime loops like React #185 (max
// update depth) that renderToString can't. Bundled by scripts/mount.mjs.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TESTS } from '../src/registry.js';

// Lightweight flush: run pending timers/microtasks so effects settle. A render
// loop (error #185) throws during these flushes and is caught below.
const flush = (ms) => new Promise((r) => setTimeout(r, ms));

export async function run(log) {
  let failures = 0;
  let passes = 0;
  for (const t of TESTS) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    let root;
    const errors = [];
    const origErr = console.error;
    console.error = (...a) => {
      const s = String(a[0] ?? '');
      if (/Minified React error|Maximum update depth|too many re-renders|#185/i.test(s)) {
        errors.push(s.split('\n')[0]);
      }
    };
    try {
      const mod = await t.load();
      const Page = mod.default;
      root = createRoot(host, {
        onUncaughtError: (err) => errors.push(String(err?.message || err)),
      });
      root.render(React.createElement(Page));
      // Let effects + a couple of timer ticks settle; a loop trips here.
      await flush(80);
      if (errors.length) throw new Error(errors[0]);
      log(`  ok   ${String(t.id).padEnd(5)} ${t.slug}`);
      passes++;
    } catch (err) {
      log(`  FAIL ${String(t.id).padEnd(5)} ${t.slug}\n       ${String(err.message).split('\n')[0]}`);
      failures++;
    } finally {
      console.error = origErr;
      try {
        if (root) root.unmount();
      } catch { /* ignore unmount errors */ }
      host.remove();
    }
  }
  log(`\nmount: ${passes} ok, ${failures} failed of ${passes + failures}`);
  return failures;
}

