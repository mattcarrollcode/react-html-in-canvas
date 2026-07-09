// scripts/conformance.jsx — SSR-bundled entry that runs the REACT conformance
// checks (and chrome checks, which mostly skip without the API) under jsdom, to
// validate the CHECKS THEMSELVES are correct. A green run here means: in a
// non-API environment, react checks pass and chrome checks skip cleanly — so any
// FAIL in real Canary is a genuine finding, not a broken check. Bundled by
// scripts/conformance.mjs.
import { runChecks, summarize } from '../src/conformance/assert.js';
import { chromeChecks } from '../src/conformance/chromeChecks.js';
import { reactChecks } from '../src/conformance/reactChecks.js';

export async function run(log) {
  const chrome = await runChecks(chromeChecks, {});
  const react = await runChecks(reactChecks, {});
  const all = [...chrome, ...react];
  const s = summarize(all);
  for (const r of all) {
    const tag =
      r.status === 'pass' ? ' ok ' :
      r.status === 'skip' ? 'skip' :
      r.status === 'fail' ? 'FAIL' : 'ERR ';
    log(`  ${tag} ${r.id.padEnd(4)} [${r.suspect}] ${r.description}`);
    if (r.status === 'fail' || r.status === 'error') {
      log(`        → ${r.detail}`);
    }
  }
  log(`\nconformance: ${s.pass} pass, ${s.fail} fail, ${s.error} error, ${s.skip} skip (of ${s.total})`);
  // In jsdom (no API), the CONTRACT is: react checks pass, chrome checks skip.
  // A react FAIL or any ERROR means a check is broken and must be fixed.
  const reactFails = react.filter((r) => r.status === 'fail' || r.status === 'error');
  return reactFails.length;
}
