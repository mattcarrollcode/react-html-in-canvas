# React × HTML-in-Canvas — Test Harness

A runnable harness that probes **how React behaves when its rendered DOM is drawn
into a `<canvas>`** via Chrome's
[HTML-in-Canvas origin trial](https://developer.chrome.com/blog/html-in-canvas-origin-trial)
(WICG [`canvas-place-element`](https://github.com/WICG/canvas-place-element)).

It implements the [test plan](./react-html-in-canvas-test-plan.md): 23 interactive
test pages, each isolating one collision between the API's **imperative paint
loop** and React's ownership of the DOM, style, update timing, and (delegated,
synthetic) event system — plus a 24th **assertion-based conformance suite** that
fails when React or Chrome misbehaves.

## Results (Chrome Canary 152, 2026-07-08)

Run against real Canary with the flag: **conformance 18 pass · 0 fail · 1 skip →
zero confirmed React bugs, zero confirmed Chrome bugs.** The core integration
pattern works (rendering, controlled forms, repaint bridge, hit-testing,
draw-space measurement, batching, 60fps animation, cross-origin security all
verified). One characterized finding (not a bug): `drawElementImage` output is
composited as a layer and isn't readable via `getImageData`/`toDataURL` — use a
compositor screenshot. Not shipped in 152: `captureElementImage` and (in three.js
0.175) `THREE.HTMLTexture`. Both element→texture upload paths — WebGL
`texElementImage2D` and WebGPU `copyElementImageToTexture` — are present.

**Shareable with the Chrome & React teams:** [`docs/FINDINGS.md`](./docs/FINDINGS.md)
is the external-facing report (1 spec question + 2 feature gaps), each with a
**standalone, no-build reproduction** in [`findings/`](./findings/) you can open
directly in Canary. Full detail
in [`docs/RESULTS.md`](./docs/RESULTS.md) and [`docs/COMPATIBILITY.md`](./docs/COMPATIBILITY.md).

## The core tension

HTML-in-Canvas requires an imperative loop:

```
onpaint → ctx.drawElementImage(el, x, y) → el.style.transform = returnedMatrix
```

React, meanwhile, owns the DOM, rewrites `style` on commit, batches updates on
its own schedule, and delegates events to the root container. This harness maps
exactly where those two models cooperate and where they fight.

## Quick start

```bash
npm install
npm run dev       # http://localhost:5173
```

Then, to exercise the **real** feature (not just the DOM fallback):

1. Install **Chrome Canary ≥ 149**.
2. Open `chrome://flags/#canvas-draw-element` → **Enabled** → relaunch.
3. Open the harness URL in Canary. The top banner turns **green** when the API
   is detected and prints the resolved symbol names.
4. Keep **stable Chrome** open on the same URL as the DOM-only control.

> Without the flag the harness runs in a graceful **DOM fallback**: every page
> still renders and is navigable, so you can develop in any browser and compare
> against Canary.

### Build & test

```bash
npm run build       # production build to dist/
npm run preview     # serve the built bundle
npm run smoke       # render every page under jsdom (catches import/render crashes)
npm run mount       # MOUNT every page with effects (catches render loops, e.g. #185)
npm run conformance # run the oracle suite headless (validates the checks themselves)
npm run test:canary # drive real Canary end-to-end; then: npm run report
```

`smoke` renders each page (SSR) to catch import/JSX crashes. `mount` goes further
— it mounts with effects via `react-dom/client`, which is what catches runtime
render loops. `conformance` runs the assertion suite (see below). All pass green.

### Conformance suite — finding React/Chrome bugs

Beyond the exploratory pages, there's an **assertion-based conformance suite**
(`src/conformance/`, route "Conformance suite") where every check has an **oracle**
and declares whether a failure implicates **Chrome** or **React**. This is what
can actually surface a platform bug (pixel fidelity, draw geometry, hit-map
correctness, cross-origin security; React batching, effect balance, StrictMode,
reconciliation). See `docs/CONFORMANCE.md`.

## Layout

```
src/
  lib/
    featureDetect.js    # probe the API surface WITHOUT hard-coding names
    canvasDraw.js       # normalized draw / capture / requestPaint / transform
    usePaintBridge.js   # commit → requestPaint → paint → transform write-back
    useDpr.js           # DPR-correct canvas sizing (anti-blur)
    instrument.js       # live metric store + hooks (paint/commit/latency/fps)
    mergeRefs.js
  components/
    CanvasStage.jsx     # the reusable 2D drawn-canvas (used by most tests)
    TestLayout.jsx      # per-page shell (hypothesis/method/controls/metrics)
    Instruments.jsx     # live metrics overlay
    NotImplemented.jsx  # placeholder for unbuilt pages
  tests/
    Test_5_1_*.jsx … Test_6_5_*.jsx   # one file per plan test
    Test_Conformance.jsx              # the assertion suite runner page
  conformance/
    assert.js  chromeChecks.js  reactChecks.js   # oracle-based checks
  registry.js           # ordered list → nav + routing
  router.js             # tiny hash router
  App.jsx  Home.jsx  main.jsx  styles.css
docs/
  HARNESS-API.md        # the contract test pages build against
  RESULTS.md            # per-test scorecard (filled from the Canary 152 run)
  COMPATIBILITY.md      # roll-up matrix + "can you ship it?" verdict
  CONFORMANCE.md        # how the oracle suite finds React/Chrome bugs
  INTEGRATION-PATTERN.md# recommended React-in-canvas integration pattern
  MANUAL-CHECKLIST.md   # the human-only interaction/motion tests
  TEST-REQUIREMENTS.md  # what's needed to run proper tests
scripts/
  run-canary.mjs report.mjs           # drive real Canary + format results
  smoke.mjs mount.mjs conformance.mjs # headless validation of the harness
```

## How the pages are structured

Every test page = `TestLayout` (shell: hypothesis, method, pass/fail crib,
controls, live metrics, observation notes) wrapping a `CanvasStage` (the drawn
canvas) — see `docs/HARNESS-API.md` for the full contract and
`src/tests/Test_5_1_*` / `Test_5_2_*` as exemplars.

The two hooks that matter:

- **`usePaintBridge`** — on every React commit it calls `requestPaint()`; on the
  `paint` event it draws the element and writes the returned transform back so
  events hit-map. Options let individual tests deliberately break the happy path
  (`manualRepaint: false`, `applyTransform: false`, `offset`, `drawDeps`).
- **`useDpr`** — sizes the backing store to `devicePixelContentBoxSize` to avoid
  the blur the blog warns about.

## Recording findings

As you run each test in Canary, fill in:

- `docs/RESULTS.md` — per-test result (✅/⚠️/❌/🚫), evidence, workaround, API notes.
- `docs/COMPATIBILITY.md` — the roll-up matrix and the go/no-go verdict.

Screenshots/recordings go in `captures/` (gitignored).

## Status of the API (as tested)

The 2D draw method has churned names (`drawElementImage` / `drawElement` /
`placeElement`); `featureDetect.js` probes all of them and the banner shows which
one resolved. **Re-run feature detection on every Canary update** — see the
caveat at the bottom of the plan.
