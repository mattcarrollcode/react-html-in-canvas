// scripts/run-canary.mjs — Automated test runner for the HTML-in-Canvas harness.
//
// This drives a REAL Chrome Canary (with the canvas-draw-element flag) via
// Playwright's CDP, because only Canary exposes the origin-trial API. It:
//   1. Seeds the `canvas-draw-element` flag into a fresh automation profile by
//      copying the `enabled_labs_experiments` list out of your normal Canary
//      profile's Local State (so we don't have to guess a CLI switch).
//   2. Starts the harness preview server (or reuses one you pass via BASE_URL).
//   3. Loads every registered route, captures the resolved API surface
//      (window.__RHIC_FEATURE__), all live metrics (window.__RHIC_INSTRUMENTS__),
//      and a screenshot.
//   4. Drives a few high-value interactions automatically (5.2 repaint, 5.6
//      hit-testing, 5.4 typing) so those metrics are populated without a human.
//   5. Writes captures/results.json and prints a summary table.
//
// Usage (run in your REAL terminal, not the sandbox):
//   node scripts/run-canary.mjs
//   BASE_URL=http://localhost:5173 node scripts/run-canary.mjs   # reuse dev server
//   HEADED=1 node scripts/run-canary.mjs                          # watch it run
//
// Requires: npm i -D playwright  (already in devDependencies)

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const ROOT = process.cwd();
const CAPTURES = join(ROOT, 'captures');
mkdirSync(CAPTURES, { recursive: true });

// --- Locate Canary + your real profile's flag list. ---
const CANARY =
  process.env.CANARY_BIN ||
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary';
const REAL_LOCAL_STATE = join(
  homedir(),
  'Library/Application Support/Google/Chrome Canary/Local State',
);

if (!existsSync(CANARY)) {
  console.error(`✗ Canary not found at:\n  ${CANARY}\n  Set CANARY_BIN=/path/to/canary`);
  process.exit(1);
}

// Read the flags you enabled in the Canary UI so we can replicate them.
let enabledLabs = ['canvas-draw-element@1'];
try {
  const ls = JSON.parse(readFileSync(REAL_LOCAL_STATE, 'utf8'));
  const found = ls?.browser?.enabled_labs_experiments;
  if (Array.isArray(found) && found.length) {
    enabledLabs = found;
    console.log(`• Read flags from your Canary profile: ${JSON.stringify(enabledLabs)}`);
  }
} catch {
  console.log(`• Could not read your Canary Local State; defaulting to ${JSON.stringify(enabledLabs)}`);
}

// Seed a fresh automation profile with just those flags. Using a separate
// profile avoids colliding with your running Canary and keeps runs reproducible.
const userDataDir = mkdtempSync(join(tmpdir(), 'rhic-canary-'));
mkdirSync(join(userDataDir, 'Default'), { recursive: true });
writeFileSync(
  join(userDataDir, 'Local State'),
  JSON.stringify({ browser: { enabled_labs_experiments: enabledLabs } }),
);

// --- Start (or reuse) the harness server. ---
let serverProc = null;
let baseUrl = process.env.BASE_URL || '';
async function ensureServer() {
  if (baseUrl) {
    console.log(`• Reusing server at ${baseUrl}`);
    return;
  }
  console.log('• Building + starting preview server…');
  await new Promise((res, rej) => {
    const b = spawn('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
    b.on('exit', (c) => (c === 0 ? res() : rej(new Error('build failed'))));
  });
  serverProc = spawn('npm', ['run', 'preview', '--', '--port', '4188'], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  baseUrl = 'http://localhost:4188';
  // Wait for it to answer.
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(baseUrl);
      if (r.ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  console.log(`• Preview server at ${baseUrl}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Serve the cross-origin fixture on a DIFFERENT port (→ different origin) so C8
// can do a real cross-origin leak test. Returns the fixture URL, or null if it
// can't bind. Uses 127.0.0.1 while the harness is on localhost — a different
// host+port pair, unambiguously cross-origin.
let xoriginServer = null;
async function startXoriginServer() {
  const html = readFileSync(join(ROOT, 'scripts', 'xorigin-fixture.html'), 'utf8');
  const PORT = 4189;
  try {
    xoriginServer = createHttpServer((req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      // Deliberately NO CORS headers — this is untrusted cross-origin content.
      res.end(html);
    });
    await new Promise((resolve, reject) => {
      xoriginServer.once('error', reject);
      xoriginServer.listen(PORT, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${PORT}/xorigin-fixture.html`;
    console.log(`• Cross-origin fixture at ${url}`);
    return url;
  } catch (e) {
    console.log(`• Could not start cross-origin fixture server: ${String(e.message || e)}`);
    return null;
  }
}

// Enumerate routes by parsing registry.js as text — we can't `import` it in Node
// (it pulls in React + JSX via lazy()). A light regex over the id/slug/priority
// fields is enough and avoids a build step for the runner itself.
async function loadRoutes() {
  const src = readFileSync(join(ROOT, 'src/registry.js'), 'utf8');
  const routes = [];
  const re =
    /id:\s*'([^']+)',\s*slug:\s*'([^']+)',\s*title:\s*'([^']*)',\s*priority:\s*'([^']*)'/g;
  let m;
  while ((m = re.exec(src))) {
    routes.push({ id: m[1], slug: m[2], title: m[3], priority: m[4] });
  }
  if (!routes.length) throw new Error('could not parse routes from src/registry.js');
  return routes;
}

async function main() {
  await ensureServer();
  const xoriginUrl = await startXoriginServer();
  const routes = await loadRoutes();

  // Default to HEADED. chrome://flags experiments (enabled_labs_experiments) are
  // often ignored by headless Chrome, which would make the origin-trial API read
  // as "not detected" even on a correctly-configured machine. Headed is the
  // reliable path for the real API run. Pass HEADLESS=1 to override.
  const headless = process.env.HEADLESS === '1';
  console.log(`• Launching Canary via Playwright (${headless ? 'headless' : 'headed'})…`);
  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      executablePath: CANARY,
      headless,
      viewport: { width: 1400, height: 900 },
      args: [
        // Belt-and-suspenders: also pass the feature flag on the command line.
        // The seeded Local State is the primary mechanism; this is a fallback.
        '--enable-blink-features=CanvasDrawElement',
      ],
    });
  } catch (err) {
    console.error(`\n✗ Failed to launch Canary via Playwright:\n  ${err.message}`);
    console.error(
      '\nIf the error mentions a missing browser, run:\n  npx playwright install chromium\n(then re-run — we still use YOUR Canary via executablePath, this just satisfies Playwright).',
    );
    if (serverProc) serverProc.kill();
    process.exit(1);
  }

  // Page handle is recreatable: a renderer crash kills the tab, so we detect it
  // and open a fresh page to keep going (and attribute the crash).
  let page = await context.newPage();
  const consoleErrors = [];
  const wire = (p) => {
    p.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    p.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
    p.on('crash', () => consoleErrors.push('RENDERER CRASH (page.on crash)'));
  };
  wire(page);
  const isCrash = (err) => /crash/i.test(String(err?.message || err));
  const freshPage = async () => {
    try { await page.close(); } catch { /* already dead */ }
    page = await context.newPage();
    wire(page);
    return page;
  };

  // First: read the resolved API surface once (home page runs detection).
  await page.goto(`${baseUrl}/#/home`, { waitUntil: 'networkidle' });
  await sleep(500);
  const feature = await page.evaluate(() => window.__RHIC_FEATURE__ || null);
  console.log('\n=== RESOLVED API SURFACE (from real Canary) ===');
  console.log(JSON.stringify(feature, null, 2));
  const apiActive = !!feature?.supported;
  console.log(apiActive ? '✓ API DETECTED — real test path' : '✗ API NOT detected — DOM fallback only');

  const results = [];
  for (const r of routes) {
    const before = consoleErrors.length;
    const rec = { ...r, metrics: {}, screenshot: null, errors: [] };
    try {
      // Navigate then FORCE A FULL RELOAD. A hash change alone doesn't remount
      // React on an already-loaded SPA, so a crash on one route would otherwise
      // persist (blank) across all subsequent routes. reload() isolates each page.
      await page.goto(`${baseUrl}/#/t/${r.slug}`, { waitUntil: 'load' });
      await page.reload({ waitUntil: 'networkidle' });
      // Reset metrics for a clean read, then let it settle/paint.
      await page.evaluate(() => window.__RHIC_INSTRUMENTS__?.reset?.());
      await sleep(500);

      // Route-specific automated interactions for the highest-value tests.
      await driveInteractions(page, r.slug, xoriginUrl);
      await sleep(400);

      rec.metrics = await page.evaluate(
        () => window.__RHIC_INSTRUMENTS__?.getSnapshot?.() || {},
      );
      // For the conformance route, also capture the full oracle results.
      if (r.slug === 'conformance') {
        rec.conformance = await page.evaluate(() => window.__RHIC_CONFORMANCE__ || null);
      }
      const shot = join(CAPTURES, `${r.id}-${r.slug}.png`);
      await page.screenshot({ path: shot });
      rec.screenshot = shot;
    } catch (err) {
      rec.errors.push(String(err.message || err));
      // If the RENDERER crashed, try to recover the breadcrumb (which check was
      // mid-flight) from sessionStorage on a fresh page, then continue the run.
      if (isCrash(err)) {
        rec.crashed = true;
        await freshPage();
        if (r.slug === 'conformance') {
          try {
            await page.goto(`${baseUrl}/#/t/${r.slug}`, { waitUntil: 'load' });
            const crashedAt = await page.evaluate(() => {
              try {
                return {
                  running: sessionStorage.getItem('rhic:conformance:running'),
                  done: JSON.parse(sessionStorage.getItem('rhic:conformance:done') || '[]'),
                };
              } catch { return null; }
            });
            if (crashedAt?.running) {
              rec.crashedAtCheck = crashedAt.running;
              rec.errors.push(`RENDERER CRASHED during conformance check: ${crashedAt.running} (completed before crash: ${(crashedAt.done || []).join(',') || 'none'})`);
              // Retry the suite WITHOUT the crashing check so the rest still runs.
              try {
                await freshPage();
                await page.goto(`${baseUrl}/#/t/${r.slug}?skip=${crashedAt.running}`, { waitUntil: 'load' });
                await page.reload({ waitUntil: 'networkidle' });
                if (xoriginUrl) {
                  await page.evaluate((u) => { window.__RHIC_XORIGIN_URL__ = u; }, xoriginUrl);
                }
                try { await page.getByRole('button', { name: /Run conformance suite/ }).first().click({ timeout: 2000 }); } catch { /* optional */ }
                for (let i = 0; i < 40; i++) {
                  const done = await page.evaluate(() => !!window.__RHIC_CONFORMANCE__);
                  if (done) break;
                  await sleep(300);
                }
                rec.conformance = await page.evaluate(() => window.__RHIC_CONFORMANCE__ || null);
                if (rec.conformance) {
                  rec.conformance.crashedCheck = crashedAt.running;
                  const shot = join(CAPTURES, `${r.id}-${r.slug}.png`);
                  await page.screenshot({ path: shot });
                  rec.screenshot = shot;
                  rec.errors.push(`(recovered: re-ran suite skipping ${crashedAt.running})`);
                }
              } catch (e2) {
                rec.errors.push(`retry-without-crasher failed: ${String(e2.message || e2)}`);
              }
            }
          } catch { /* breadcrumb best-effort */ }
        }
      }
    }
    rec.errors.push(...consoleErrors.slice(before));
    results.push(rec);
    const flag = rec.crashed ? '💥' : rec.errors.length ? '✗' : '✓';
    const crashNote = rec.crashedAtCheck ? `  CRASHED@${rec.crashedAtCheck}` : '';
    console.log(`${flag} ${r.id.padEnd(5)} ${r.slug}  paint=${rec.metrics.paint ?? '-'} commit=${rec.metrics.commit ?? '-'}${rec.errors.length ? '  ERR' : ''}${crashNote}`);
  }

  const out = {
    when: new Date().toISOString(),
    canary: await getCanaryVersion(),
    apiActive,
    feature,
    results,
  };
  writeFileSync(join(CAPTURES, 'results.json'), JSON.stringify(out, null, 2));
  console.log(`\n• Wrote captures/results.json (${results.length} routes)`);
  console.log(`• Screenshots in captures/`);

  await context.close();
  if (serverProc) serverProc.kill();
  xoriginServer?.close();
  process.exit(0);
}

// Programmatic interactions so key metrics populate without a human. Best-effort:
// each block uses the on-page controls by visible text/role. A missing control is
// not fatal (wrapped in try/catch). These fill most of the automatable evidence;
// truly manual checks (find-in-page, screen reader, flicker MOTION) are listed in
// docs/MANUAL-CHECKLIST.md.
async function driveInteractions(page, slug, xoriginUrl) {
  const clickByName = async (re, timeout = 1500) => {
    await page.getByRole('button', { name: re }).first().click({ timeout });
  };
  try {
    if (slug === 'conformance') {
      // Inject the cross-origin fixture URL so C8 runs a real leak test.
      if (xoriginUrl) {
        await page.evaluate((u) => { window.__RHIC_XORIGIN_URL__ = u; }, xoriginUrl);
      }
      // Run the assertion suite and wait for results to land on window.
      try { await clickByName(/Run conformance suite/); } catch { /* optional */ }
      // Poll for completion (suite is async; chrome checks include 500ms waits +
      // C8's cross-origin load can take ~1.5s).
      for (let i = 0; i < 40; i++) {
        const done = await page.evaluate(() => !!window.__RHIC_CONFORMANCE__);
        if (done) break;
        await sleep(300);
      }
    } else if (slug === 'repaint-propagation') {
      for (let i = 0; i < 5; i++) {
        await clickByName(/Increment/);
        await sleep(60);
      }
      // Also exercise the burst to probe batching under rapid updates.
      try { await clickByName(/Burst/); await sleep(1200); } catch { /* optional */ }
    } else if (slug === 'controlled-forms') {
      const input = page.locator('input').first();
      await input.click({ timeout: 1500 });
      // One deliberate fast keystroke for a REAL keystroke→paint latency (the
      // multi-char type() inflates the mark/measure window into an artifact).
      await input.press('a');
      await sleep(120);
      await input.type('canary', { delay: 30 }); // then fill for the screenshot
    } else if (slug === 'hit-testing') {
      for (const n of ['0', '7', '13', '19']) {
        await clickByName(new RegExp(`^${n}$`));
        await sleep(40);
      }
      // Toggle transform write-back OFF, then click again to show breakage path.
      try {
        await page.getByRole('checkbox', { name: /Apply transform/ }).click({ timeout: 1000 });
        await clickByName(/^5$/);
      } catch { /* optional */ }
    } else if (slug === 'event-delegation') {
      // Click each region's button so rootClicks/portalClicks/docClicks populate.
      for (const re of [/root onClick/, /portal onClick/, /click me/]) {
        try { await clickByName(re); await sleep(60); } catch { /* region optional */ }
      }
      // Flip stopPropagation and click again to test the doc-listener gate.
      try {
        await page.getByRole('checkbox', { name: /stopPropagation/ }).click({ timeout: 1000 });
        await clickByName(/click me/);
      } catch { /* optional */ }
    } else if (slug === 'measurement') {
      // Place the popover via getBoundingClientRect so the rect/delta metrics set.
      try { await clickByName(/popover at getBoundingClientRect/); } catch { /* optional */ }
      await sleep(200);
    } else if (slug === 'focus-selection') {
      // Programmatic focus + tab traversal to populate focus metrics.
      try { await clickByName(/Focus field 3/); await sleep(80); } catch { /* optional */ }
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      try { await clickByName(/Select all in field 1/); } catch { /* optional */ }
      await sleep(120);
    } else if (slug === 'strictmode') {
      await sleep(300); // effect mount/cleanup counters settle on load
    } else if (slug === 'concurrent') {
      // Type into the transition filter + fire the batch button.
      try {
        const inp = page.locator('input').first();
        await inp.click({ timeout: 1000 });
        await inp.type('item 1', { delay: 20 });
        await sleep(200);
      } catch { /* optional */ }
      try { await clickByName(/Fire 3 setStates/); await sleep(150); } catch { /* optional */ }
    } else if (slug === 'css-in-js') {
      // Nudge the CSS-var slider so cssVarHue changes + a commit repaints.
      try {
        const slider = page.locator('input[type=range]').first();
        await slider.focus();
        for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
      } catch { /* optional */ }
      await sleep(200);
    } else if (slug === 'portals-context') {
      // Toggle theme so both consumers update; open the body-portaled modal.
      try { await clickByName(/Toggle theme/); await sleep(80); } catch { /* optional */ }
      try { await clickByName(/Open modal/); await sleep(120); } catch { /* optional */ }
    } else if (slug === 'changed-elements') {
      // Mutate one panel so lastChangedCount + changedElementsSupported populate.
      try { await clickByName(/Mutate A/); await sleep(80); } catch { /* optional */ }
      try { await clickByName(/Mutate B/); await sleep(80); } catch { /* optional */ }
    } else if (slug === 'accessibility') {
      try { await clickByName(/Toggle aria-pressed/); } catch { /* optional */ }
      try { await clickByName(/Update live region/); } catch { /* optional */ }
      await sleep(150);
    } else if (slug === 'transform-style-ownership') {
      await sleep(1400); // let the ticker run (paint_conflict vs paint_safe)
    } else if (slug === 'animation') {
      await sleep(1600); // let fps meter settle
    } else if (slug.startsWith('r3f') || slug.startsWith('texture') || slug === 'webgpu') {
      // Bump the 3D counter if present so textureUpdates climbs, then let it spin.
      try { await clickByName(/Bump counter/); } catch { /* optional */ }
      await sleep(1600);
    }
  } catch {
    /* interaction is best-effort; missing control is not fatal */
  }
}

async function getCanaryVersion() {
  return new Promise((res) => {
    const p = spawn(CANARY, ['--version']);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('exit', () => res(out.trim()));
    p.on('error', () => res('unknown'));
  });
}

main().catch((err) => {
  console.error(err);
  if (serverProc) serverProc.kill();
  xoriginServer?.close();
  process.exit(1);
});
