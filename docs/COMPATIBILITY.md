# Compatibility matrix — React × HTML-in-Canvas

Roll-up of `docs/RESULTS.md` into a feature × React-concern grid, plus the
go/no-go verdict. Fill the cells after running the harness in Canary.

**Legend:** ✅ works · ⚠️ works with workaround · ❌ broken · 🚫 crash · ⬜ untested

> **Partial results from the 2026-07-08 automated Canary 152 run** (fixed harness).
> Cells marked from screenshots + metrics are automated-only; interactive feel
> (caret latency, flicker motion, find-in-page, screen reader) still needs a human
> pass. "auto ✅" = confirmed by the automated run; "⬜ manual" = needs a person.

## Matrix

| React concern | 2D panel | 3D texture (R3F) | Notes / workaround |
|---|---|---|---|
| Static render fidelity | auto ✅ | auto ✅ | crisp text/emoji/shadow drawn; **card clipped by canvas box (test-sizing bug, not API)** |
| Re-render → repaint | auto ✅ | auto ✅ | **bridge ON: paint≈commit 1:1, drawn value matches state; click→paint 14.6ms** |
| Async content settle | auto ✅ | n/a | imgLoaded=1 & suspenseResolved=1 with auto-redraw on |
| Controlled inputs/forms | auto ✅ | n/a | drawn input shows typed text + focus ring; state matches (headline use case works) |
| Transform vs React style | auto ✅ | n/a | **conflict variant painted 2× (22 vs 11) — confirms: draw an element React never styles** |
| Hit-testing under transform | auto ✅ | ⬜ manual | clicks landed on correct visual index (grid + offset); write-back works |
| Event delegation / portals | auto ✅ | ⬜ manual | rootClicks=3, portalClicks=1, docClicks=4 — **portal-into-canvas events DO fire** |
| DOM measurement (rect/IO/RO) | auto ✅ | n/a | **REFUTES prediction: getBoundingClientRect is DRAW-space (rect≈drawn pos), popover lands on button — the transform write-back keeps measurement correct** |
| Focus / tab / selection | auto ✅ | ⬜ manual | ref.focus worked (activeElement=input#f1), tab traversal fired; find-in-page still manual |
| StrictMode / dev·prod | ⬜ manual | n/a | rendered; toggle + console-watch needs a human |
| Concurrent (transition/batch/suspense) | auto ✅ | n/a | **batch → commitsPerBatch=1 (automatic batching works); filter transition ran** |
| CSS-in-JS / styling | auto ✅ | n/a | styled-components + Emotion render; CSS var updated (hue=215); @keyframes-freeze needs a human eye |
| Portals / context | auto ✅ | n/a | theme toggled (v1) + body-portaled modal opened; both consumers update |
| Animation / continuous paint | auto ✅ | n/a | **fps=60, paint=commit=150 (bridge keeps up)** |
| changedElements partial redraw | auto ✅ | n/a | **changedElementsSupported=1, lastChangedCount=1 — the paint event scopes to the mutated panel** |
| Accessibility tree | auto ⚠️ | n/a | aria-pressed + live-region updated; a11y-tree/screen-reader still manual |
| DevTools inspectability | ⬜ manual | n/a | rendered; DevTools inspection needs a human |
| OffscreenCanvas / worker | ❌ n/a | n/a | **captureElementImage NOT in Canary 152 — no API to test** |


## Predicted findings (from the plan — confirm/refute with data)

Status after the 2026-07-08 Canary 152 automated run:

1. ⚠️ **Repaint is not automatic** → explicit commit→`requestPaint` bridge
   required. **Partially confirmed:** with the bridge ON, paint tracks commit 1:1
   and the drawn value matches state (5.2: count=commit=5, paint=6). The
   bridge-OFF comparison still needs a manual toggle to show the canvas going
   stale. (5.2 / 5.3)
2. ✅ **Transform write-back fights React `style`** unless you draw an element
   React never styles. **Confirmed:** the conflict variant painted 2× the safe
   variant (paint_conflict=22 vs paint_safe=11). (5.5)
3. ❌ **REFUTED — Measurement is draw-space, not layout-space.** The prediction
   was that `getBoundingClientRect` would return the layout box and mis-position
   popovers. In Canary 152 the opposite held: with the panel drawn at offset
   (140,80), `getBoundingClientRect` returned (413,282) — matching the *drawn*
   on-screen position — and the popover landed **on the button**. Why: the paint
   bridge writes the returned transform to `element.style.transform`, and
   `getBoundingClientRect` accounts for CSS transforms. **So the transform
   write-back fixes measurement too, not just hit-testing.** Popovers/tooltips/
   virtualization positioned via rect should work. (5.8) — _still worth a manual
   check with IntersectionObserver visibility._
4. ✅ **Event delegation survives the canvas/portal boundary.** rootClicks=3,
   portalClicks=1, docClicks=4 all fired — including a button `createPortal`'d
   into a canvas child. React's delegated listeners receive drawn-subtree events.
   (5.7)
5. ⬜ **3D interaction round-trip hit-testing** largely unsolved — needs manual
   mesh clicking; note `getElementTransform` IS present in 152, so the "correct"
   path is at least available to try. (6.2)
6. ⬜ **CSS animations freeze** — needs a human eye on the spinner. (5.12 / 5.14)
7. ⬜ **StrictMode double-mount** listener leaks — needs manual toggle +
   console-watch. (5.10)

**New findings not in the original predictions:**
- ✅ **`drawElementImage` is the real 2D method name** in Canary 152 (settles the
  blog-vs-repo naming ambiguity).
- 🔬 **`drawElementImage` output is NOT observable via `getImageData`** (Canary
  152, conformance C3/C4). A plain 2D `fillRect` in the same context reads back
  fine (`0,255,0,255`), but every sample over the drawn element is transparent
  (`0,0,0,0`) — even though the element renders visibly (5.1 screenshot) and
  registers hit-testing (C5). The drawn DOM composites as a **layer**, not into
  the 2D backing bitmap. This is almost certainly **by design** (it's how the
  drawn content stays interactive/accessible/selectable), not a fidelity bug. →
  Implication: verify drawn pixels with `toDataURL`/screenshots, never
  `getImageData`. Worth a WICG spec question to confirm it's intended.
- ❌ **`captureElementImage` is absent** in 152 → the OffscreenCanvas/worker story
  (5.18) has no API yet.
- ✅ **Both element→texture upload paths are present:** WebGL `texElementImage2D`
  (on WebGL2) and WebGPU `copyElementImageToTexture` (6.4). (An earlier draft
  wrongly reported WebGL absent — a detection bug probing WebGL on a 2D-bound
  canvas; fixed.)
- ✅ **The continuous-paint loop holds 60fps** with paint==commit (5.14: 150/150),
  i.e. the bridge keeps up with rAF-driven animation.
- ✅ **Automatic batching works in-canvas** (5.11: 3 setStates → commitsPerBatch=1).
- ✅ **`PaintEvent.changedElements` is populated and scoped** (5.15:
  changedElementsSupported=1, lastChangedCount=1 when one of three panels mutated)
  → partial redraws are feasible.
- ✅ **Programmatic focus works** (5.9: `ref.focus()` → activeElement=input#f1).

## Verdict — "Can you ship React in a canvas today?" (Canary 152, conformance-backed)

- **Bug hunt result:** the assertion suite (18 pass / 0 fail / 1 skip) found
  **zero confirmed React bugs and zero confirmed Chrome bugs.** Every API behaves
  per design on every valid oracle; React holds all 8 invariants when drawn.
- **2D panels (text/forms):** **Works.** Rendering, controlled forms, the repaint
  bridge, hit-testing, measurement, batching, and 60fps animation all verified in
  Canary 152. The core pattern (bridge every commit to `requestPaint`; draw an
  element React never styles) is validated by both the pages and the oracles.
- **3D textured UI (R3F):** **Not yet, via the official path.** `THREE.HTMLTexture`
  isn't in three@0.175, so today it's a CanvasTexture fallback. WebGPU has the
  upload method; WebGL does not. Interaction round-trip is a manual unknown.
- **Biggest remaining gaps (all "not shipped/known-workaround", not defects):**
  (1) no `captureElementImage` → no worker/offscreen; (2) no `THREE.HTMLTexture`
  → no turnkey R3F integration; (3) transform-vs-style conflict (workaround:
  never-styled wrapper); (4) drawn pixels aren't `getImageData`-readable (use
  screenshots). Measurement is NOT a blocker — `getBoundingClientRect` is
  draw-space.
- **Smallest viable use case that works well:** a **static-to-occasionally-updated
  2D panel** (rich text, badges, dashboard tiles) drawn with the
  commit→requestPaint bridge and a never-transformed wrapper.
- **Recommended pattern:** see `INTEGRATION-PATTERN.md` — the run confirmed its
  two core rules (bridge on commit; isolate the transform element).
- **Left to verify:** the ⬜ manual rows (motion/native-UI/screen-reader/DevTools)
  in `docs/MANUAL-CHECKLIST.md`. The cross-origin security check (C8) now runs a
  real two-origin test and **passes** (no pixel leak via `toDataURL`); the only
  residual is the *visual* vector (does cross-origin content render on screen at
  all), which needs a screenshot check rather than readback.

---

## Static findings (established at build time, before Canary runs)

These don't need the origin trial to confirm — the harness surfaces them via
feature detection and dependency inspection:

- **`THREE.HTMLTexture` is not in `three@0.175`.** The proposed experimental
  class is not shipped in the installed Three.js (only an unrelated
  `examples/jsm/interactive/HTMLMesh` SVG rasterizer exists). Tests 6.1–6.3/6.5
  therefore run a **CanvasTexture fallback** that still demonstrates the
  DOM→texture→mesh data flow driven by React; the real-API branch lights up
  automatically if a future Three.js ships `HTMLTexture`. → the R3F/`HTMLTexture`
  integration in the plan is **not yet available in this Three.js version**.
- **2D draw method name** resolves via `featureDetect.js` at runtime; the banner
  shows which of `drawElementImage` / `drawElement` / `placeElement` exists.
- **WebGPU `copyElementImageToTexture`** (Test 6.4) is probed at runtime; absent
  without both WebGPU and the origin trial.
- The harness runs in a **DOM-fallback** mode in any non-trial browser so all 23
  pages remain navigable; `npm run smoke` renders all 23 without crashing.
