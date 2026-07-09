// scripts/ssrSmoke.jsx — SSR entry bundled by Vite (handles React CJS interop).
// Renders every registered page to a string; throws on the first failure.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TESTS } from '../src/registry.js';

export async function run(log) {
  let failures = 0;
  let passes = 0;
  for (const t of TESTS) {
    try {
      const mod = await t.load();
      const Page = mod.default;
      if (typeof Page !== 'function') throw new Error('no default export component');
      const html = renderToString(React.createElement(Page));
      if (!html || html.length < 20)
        throw new Error(`suspiciously short output (${html.length}b)`);
      log(`  ok   ${String(t.id).padEnd(5)} ${t.slug}  (${html.length}b)`);
      passes++;
    } catch (err) {
      log(`  FAIL ${String(t.id).padEnd(5)} ${t.slug}\n       ${String(err.message).split('\n')[0]}`);
      failures++;
    }
  }
  log(`\nsmoke: ${passes} ok, ${failures} failed of ${passes + failures}`);
  return failures;
}
