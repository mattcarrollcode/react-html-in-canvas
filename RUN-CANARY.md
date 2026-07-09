# RUN THIS — Canary test runbook

You have Canary installed with the `canvas-draw-element` flag enabled. Here's the
exact path to real results. **Run these in your own terminal** (the assistant's
sandbox can't launch Chrome — macOS blocks it there — but your normal shell can).

---

## Option A — automated capture (recommended first)

One command builds the harness, launches **your Canary** (seeded with the flag it
read from your Canary profile), visits all 23 routes, drives the key
interactions, and captures the resolved API surface + metrics + screenshots.

```bash
cd react-html-in-canvas
npm install                 # if you haven't (adds playwright)
npm run test:canary         # launches YOUR Canary, runs everything
npm run report              # -> captures/REPORT.md (readable summary)
```

Then open **`captures/REPORT.md`**. The first thing to check:

> **API active: ✅ YES** and `draw = "drawElementImage"` (or whatever name your
> build resolved). If it says **❌ NO**, the flag didn't take in the automated
> profile — see Troubleshooting.

Artifacts produced:
- `captures/results.json` — raw metrics per route (incl. the conformance suite)
- `captures/REPORT.md` — formatted summary + API surface + conformance table
- `captures/<id>-<slug>.png` — a screenshot of every test

The runner also starts a **cross-origin fixture server** on `127.0.0.1:4189` and
injects its URL so the security check (C8) runs a real two-origin pixel-leak test
automatically — no setup needed. C8 skips only if that server can't bind.

Useful env vars:
```bash
HEADLESS=1 npm run test:canary                 # headless (may hide flag-gated API — see notes)
BASE_URL=http://localhost:5173 npm run test:canary   # reuse a running `npm run dev`
CANARY_BIN="/path/to/Canary" npm run test:canary     # non-default install path
```

> **Why headed by default:** Chrome often ignores `chrome://flags` experiments in
> headless mode, which would make the API read as "not detected." Headed is the
> reliable path. A window will open and drive itself — that's expected.

---

## Option B — manual (the interactive tests need this anyway)

The automated run now drives most clicks/typing/toggles and captures metrics +
screenshots. But some things a script can't judge: **motion** (flicker/jump),
**native UI** (find-in-page, right-click), **screen readers**, and **typing
feel**. Those are itemized with checkboxes in **`docs/MANUAL-CHECKLIST.md`**
(~20–30 min). For them:

```bash
cd react-html-in-canvas
npm run dev
```

Open the printed URL **in Canary** (confirm the banner is green), and also in
**stable Chrome** (the DOM-only control). Work top-to-bottom; each page has
Controls + Live-metrics. Record findings in `docs/RESULTS.md`.

The tests that specifically need a human (see `docs/TEST-REQUIREMENTS.md` §3 for
the full map): 5.4, 5.5, 5.6, 5.7, 5.9, 5.11, 5.16 (screen reader), 5.17 (React
DevTools), and the 3D interaction feel of 6.1/6.2.

---

## What "proper" looks like when done

1. `captures/REPORT.md` shows **API active: YES** and the real symbol names.
2. `docs/RESULTS.md` has a filled block per test (automated metrics + your manual
   notes).
3. `docs/COMPATIBILITY.md` matrix filled and the verdict written.
4. Screenshots in `captures/` back up the fidelity (5.1) and flicker (5.5) calls.

---

## Troubleshooting

**Report says API NOT active / banner not green in the automated run:**
- Confirm your real Canary shows it working: open Canary yourself → `npm run dev`
  → the banner should be green. If it is but automation isn't, the seeded profile
  didn't pick up the flag.
- Re-run headed (default). Avoid `HEADLESS=1` for the real API check.
- Verify the flag string: `node scripts/print-flags.mjs` (below) should list
  `canvas-draw-element@1`.

**Playwright complains about a missing browser:**
```bash
npx playwright install chromium
```
We still use *your* Canary via `executablePath`; this just satisfies Playwright's
launcher.

**Canary is installed somewhere non-standard:**
```bash
CANARY_BIN="/full/path/to/Google Chrome Canary" npm run test:canary
```

**Chrome 152 vs the OT window (148–150):** the origin *trial* covers 148–150, but
the local **flag** enables the feature regardless of version, so 152 + flag is
fine for local testing. (You just can't rely on an OT token at 152.)

---

## Note on API symbol names

The blog and WICG repo disagree (`drawElementImage` vs `drawElement` /
`placeElement`). The harness feature-detects all three and reports which exists —
that resolved name in `captures/REPORT.md` is itself a finding worth recording.
