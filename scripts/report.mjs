// scripts/report.mjs — Turn captures/results.json (from run-canary.mjs) into a
// readable Markdown report at captures/REPORT.md: the resolved API surface, a
// summary table of every route with key metrics + error flags, and links to the
// screenshots. Run after run-canary.mjs:  node scripts/report.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const CAPTURES = join(process.cwd(), 'captures');
const src = join(CAPTURES, 'results.json');
if (!existsSync(src)) {
  console.error('✗ captures/results.json not found — run `npm run test:canary` first.');
  process.exit(1);
}

const data = JSON.parse(readFileSync(src, 'utf8'));
const f = data.feature || {};
const lines = [];

lines.push('# Canary run report — React × HTML-in-Canvas');
lines.push('');
lines.push(`- **When:** ${data.when}`);
lines.push(`- **Canary:** ${data.canary}`);
lines.push(`- **API active:** ${data.apiActive ? '✅ YES (real test path)' : '❌ NO (DOM fallback only)'}`);
lines.push('');
lines.push('## Resolved API surface');
lines.push('');
lines.push('| Symbol | Value |');
lines.push('|---|---|');
for (const k of ['draw', 'capture', 'requestPaint', 'onpaint', 'layoutsubtree', 'getElementTransform', 'webgl', 'webgpu', 'supported']) {
  lines.push(`| \`${k}\` | \`${JSON.stringify(f[k])}\` |`);
}
if (f.userAgent) {
  lines.push('');
  lines.push(`_UA: ${f.userAgent}_`);
}

// --- Conformance suite results (the headline: real defects, attributed) ------
const confRec = data.results.find((r) => r.slug === 'conformance');
const conf = confRec?.conformance;
if (conf) {
  const s = conf.summary;
  lines.push('');
  lines.push('## Conformance suite (oracle checks)');
  lines.push('');
  if (conf.crashedCheck) {
    lines.push(`> 💥 **RENDERER CRASH during check \`${conf.crashedCheck}\`.** That check crashed the`);
    lines.push('> Chrome tab — a serious candidate Chrome finding (or a check bug). The suite was');
    lines.push(`> re-run with \`${conf.crashedCheck}\` skipped; results below exclude it. Investigate`);
    lines.push('> that check in isolation (see docs/CONFORMANCE.md).');
    lines.push('');
  }
  lines.push(`**${s.pass} pass · ${s.fail} fail · ${s.error} error · ${s.skip} skip** of ${s.total}`);
  lines.push('');
  if (s.failByChrome.length) lines.push(`- 🔴 **Chrome-attributed failures:** ${s.failByChrome.join(', ')}`);
  if (s.failByReact.length) lines.push(`- 🔴 **React-attributed failures:** ${s.failByReact.join(', ')}`);
  if (!s.failByChrome.length && !s.failByReact.length) {
    lines.push('- ✅ No failures. Every non-skipped oracle passed → no React or Chrome defects surfaced.');
  }
  lines.push('');
  lines.push('| ID | Suspect | Status | Check | Detail |');
  lines.push('|----|---------|--------|-------|--------|');
  for (const r of conf.results) {
    const st = r.status === 'pass' ? '✅' : r.status === 'skip' ? '⚪️' : '❌';
    const detail = (r.detail || '').replace(/\|/g, '\\|').slice(0, 120);
    lines.push(`| ${r.id} | ${r.suspect} | ${st} ${r.status} | ${r.description.replace(/\|/g, '\\|')} | ${detail} |`);
  }
  // Notes (diagnostic breadcrumbs) for any failing/errored check — these carry the
  // actual sampled values needed to tell a real bug from a test bug.
  const withNotes = conf.results.filter(
    (r) => (r.status === 'fail' || r.status === 'error') && r.notes && r.notes.length,
  );
  if (withNotes.length) {
    lines.push('');
    lines.push('**Diagnostics for failures:**');
    lines.push('');
    for (const r of withNotes) {
      lines.push(`- **${r.id}**: ${r.notes.map((n) => String(n).replace(/\|/g, '\\|')).join(' · ')}`);
    }
  }
  lines.push('');
  lines.push('> A **skip** = the check\'s prerequisite API was absent (expected for sub-APIs');
  lines.push('> like captureElementImage). A **fail/error** with suspect=chrome is a candidate');
  lines.push('> Chrome bug; suspect=react a candidate React bug. Verify vs the WICG spec /');
  lines.push('> React docs before filing (see docs/CONFORMANCE.md).');
}

lines.push('');
lines.push('## Per-route results');
lines.push('');
lines.push('| Test | Slug | paint | commit | key metrics | errors | shot |');
lines.push('|------|------|------:|-------:|-------------|:------:|------|');
for (const r of data.results) {
  const m = r.metrics || {};
  const key = Object.entries(m)
    .filter(([k]) => !['paint', 'commit'].includes(k))
    .slice(0, 4)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
  const shot = r.screenshot ? `[png](${basename(r.screenshot)})` : '—';
  const err = r.errors?.length ? `⚠️ ${r.errors.length}` : '';
  lines.push(
    `| ${r.id} | ${r.slug} | ${m.paint ?? '-'} | ${m.commit ?? '-'} | ${key} | ${err} | ${shot} |`,
  );
}

// Surface any errors in full so they're actionable.
const withErrors = data.results.filter((r) => r.errors?.length);
if (withErrors.length) {
  lines.push('');
  lines.push('## Errors');
  lines.push('');
  for (const r of withErrors) {
    lines.push(`### ${r.id} ${r.slug}`);
    for (const e of r.errors) lines.push(`- \`${e}\``);
    lines.push('');
  }
}

lines.push('');
lines.push('> Next: transcribe these into `docs/RESULTS.md` (add your manual');
lines.push('> observations for the interactive tests), then roll up into');
lines.push('> `docs/COMPATIBILITY.md`.');

const out = join(CAPTURES, 'REPORT.md');
writeFileSync(out, lines.join('\n') + '\n');
console.log(`• Wrote ${out}`);
console.log(`• API active: ${data.apiActive}`);
console.log(`• ${data.results.length} routes, ${withErrors.length} with errors`);
