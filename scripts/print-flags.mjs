// scripts/print-flags.mjs — Diagnostic: show which chrome://flags experiments the
// runner will seed into its automation profile (read from your real Canary
// profile's Local State). Confirms `canvas-draw-element@1` is present.
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const p = join(homedir(), 'Library/Application Support/Google/Chrome Canary/Local State');
if (!existsSync(p)) {
  console.log(`✗ No Canary Local State at:\n  ${p}`);
  console.log('  (Open Canary at least once, enable the flag, then re-check.)');
  process.exit(1);
}
try {
  const ls = JSON.parse(readFileSync(p, 'utf8'));
  const ex = ls?.browser?.enabled_labs_experiments || [];
  console.log(`enabled_labs_experiments (${ex.length}):`);
  for (const e of ex) console.log(`  - ${e}`);
  const hit = ex.some((e) => /canvas-draw-element/i.test(e));
  console.log(hit ? '\n✅ canvas-draw-element is enabled' : '\n❌ canvas-draw-element NOT found — enable it in chrome://flags');
  process.exit(hit ? 0 : 1);
} catch (e) {
  console.log('✗ Could not parse Local State:', e.message);
  process.exit(1);
}
