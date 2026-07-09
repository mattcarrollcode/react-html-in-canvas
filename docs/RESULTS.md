# Results — React × HTML-in-Canvas

Findings from running the harness in **Chrome Canary 152** with
`chrome://flags/#canvas-draw-element` enabled (automated via `npm run test:canary`
+ conformance suite), plus the manual checklist for interaction-only items.

**Legend:** ✅ works · ⚠️ works with caveat · ❌ broken · 🔬 characterized finding
(not a bug) · ⚪️ N/A or unshipped · ⬜ manual pass still needed

## Run environment

- Chrome Canary **152.0.7938.0** · macOS · React 19 · production build · flag on.
- **Resolved API surface** (from `featureDetect`, confirmed live):
  - `draw` = **`drawElementImage`** ✅ — settles the blog-vs-repo naming question.
  - `requestPaint` ✅ · `onpaint` ✅ · `getElementTransform` ✅
  - `capture` (`captureElementImage`) = **null** — not shipped in 152.
  - `webgl` (`texElementImage2D`) = **present** on WebGL2 (an earlier "null" was a
    detection bug — probing WebGL on a canvas already used for 2D; fixed).
  - `webgpu` present; `copyElementImageToTexture` confirmed on the queue (C-side).
  - `layoutsubtree` — **not detectable** (not reflected as an IDL property; the
    attribute is required-and-functional regardless — always set it).
- **Conformance suite: 18 pass · 0 fail · 0 error · 1 skip.** Zero confirmed React
  bugs, zero confirmed Chrome bugs. One characterized finding (getImageData, below).

## Headline conclusions

1. **The core integration pattern works.** commit → `requestPaint` → `paint` →
   `drawElementImage` → transform write-back is reliable; drawn pixels track
   committed React state; 60fps under animation.
2. **Zero React bugs, zero Chrome bugs** across the full assertion battery.
3. **One real characterized finding (not a bug):** `drawElementImage` output is
   composited as a layer and is **not observable via `getImageData`/`toDataURL`**
   (plain 2D drawing in the same context is). Use a compositor screenshot for
   pixel checks. Candidate WICG spec question, not a defect.
4. **One capability isn't shipped in 152:** `captureElementImage` (worker/offscreen
   snapshot). Both element→texture upload paths — WebGL `texElementImage2D` and
   WebGPU `copyElementImageToTexture` — ARE present.

---

## Summary table

| Test | Name | Pri | Result | One-line finding |
|------|------|-----|--------|------------------|
| 5.1 | Static render fidelity | 🔴 | ✅ | Full card renders — text, emoji, RTL Arabic, shadow, swatches; crisp. |
| 5.2 | Re-render → repaint | 🔴 | ✅ | Bridge ON: paint≈commit (64/66), click→paint ~15ms. Bridge-OFF ⬜ manual. |
| 5.3 | Async content settling | 🔴 | ✅ | img/Suspense settle draws with auto-redraw; img needs `onLoad→requestPaint`. |
| 5.4 | Controlled inputs & forms | 🔴 | ✅ | Typed text + focus ring drawn; state matches. IME/paste ⬜ manual. |
| 5.5 | Transform vs React style | 🔴 | ✅ | Conflict variant paints 2× (24 vs 12) — draw an element React never styles. |
| 5.6 | Hit-testing under transform | 🔴 | ✅ | Clicks land on correct visual index at offset; write-back required. |
| 5.7 | Event delegation / portals | 🟠 | ✅ | root/portal/doc clicks all fire; portal-into-canvas events bubble. |
| 5.8 | DOM measurement | 🟠 | ✅ | `getBoundingClientRect` is **draw-space** (rect→413,282 at offset 140,80). |
| 5.9 | Focus, tab, selection | 🟠 | ✅ | `ref.focus()` works (activeElement=input#f1); find-in-page ⬜ manual. |
| 5.10 | StrictMode / dev·prod | 🟠 | ⬜ | Renders; balance + console-watch is a manual pass. |
| 5.11 | Concurrent | 🟠 | ✅ | Batch → 1 commit; transition filter runs; tearing check ⬜ manual. |
| 5.12 | CSS-in-JS / styling | 🟡 | ✅ | styled-components + Emotion + CSS vars render; @keyframes-freeze ⬜ manual. |
| 5.13 | Portals / context | 🟡 | ✅ | Theme toggles both consumers; body-portaled modal opens. |
| 5.14 | Animation | 🟡 | ✅ | 60fps, paint==commit (150/150); bridge keeps up. |
| 5.15 | changedElements | 🟡 | ✅ | `changedElements` populated + scoped to the mutated panel. |
| 5.16 | Accessibility tree | 🟠 | ⬜ | aria state updates; a11y-tree + screen reader is a manual pass. |
| 5.17 | DevTools inspectability | 🟡 | ⬜ | Renders; DevTools/React-DevTools inspection is manual. |
| 5.18 | Offscreen / worker | 🟡 | ⚪️ | `captureElementImage` not shipped in 152 — nothing to exercise. |
| 6.1 | R3F baseline | 🔴 | ⚠️ | Cube textured + updates on state; via **CanvasTexture fallback** (no HTMLTexture). |
| 6.2 | 3D interaction | 🟠 | ⬜ | `getElementTransform` present; round-trip feel is a manual pass. |
| 6.3 | Texture timing | 🟠 | ✅ | Strategies run at 60fps; per-strategy tearing ⬜ manual eye. |
| 6.4 | WebGPU path | 🟡 | 🔬 | `navigator.gpu` + `copyElementImageToTexture` present; full upload demo TBD. |
| 6.5 | Element→texture perf | 🟡 | ✅ | 60fps at tested sizes; CanvasTexture-baseline (no HTMLTexture in three@0.175). |
| C0 | Conformance suite | 🔴 | ✅ | 18 pass / 0 fail / 0 error / 1 skip. |

Anything marked ⬜ is not a failure — it needs the human pass in
`docs/MANUAL-CHECKLIST.md` (motion, native UI, screen reader, DevTools).

---

## Conformance detail (the assertion battery)

Chrome checks — see `docs/CONFORMANCE.md` for what each oracle proves:

| ID | Result | Note |
|----|--------|------|
| C1 | ✅ | draw method resolves (`drawElementImage`) |
| C2 | ✅ | returns a valid DOMMatrix |
| C3 | ✅ 🔬 | **drawn output composited as a layer — not in `getImageData`** (plain 2D is) |
| C4 | ✅ | draw offset positions content (verified via hit-rect) |
| C5 | ✅ | transform write-back → rect reflects drawn offset (draw-space) |
| C6 | ✅ | `requestPaint` fires the `paint` event |
| C7 | ✅ | `PaintEvent.changedElements` is an array |
| C8 | ✅ | cross-origin fixture: no pixels leaked via toDataURL (magenta-samples=0) |
| C9 | ✅ | `getElementTransform` returns a usable transform |
| C10 | ⚪️ | `captureElementImage` not present in 152 (feature gap F2) |
| C11 | ✅ | WebGL `texElementImage2D` present on WebGL2 (element→texture upload) |

React checks — all 8 pass (R1 batching, R2 effect cleanup, R3 StrictMode balance,
R4 controlled input, R5 layout-effect order, R6 keyed reconciliation, R7
convergence, R8 portals). No React invariant breaks when its output is drawn.

---

## Bugs found

Across all runs, the harness surfaced bugs — **all in our own code**, none in
React or Chrome. They're fixed and now guarded by regression tests (`npm run
mount` catches render loops; `npm run conformance` self-validates the oracles):

- render loop (over-subscribed metric store, React #185)
- DPR double-scale clipping (drawElementImage is already DPR-aware)
- `layoutsubtree` detection false-positive, then over-correction
- conformance rig: cold draw (must draw inside `paint`), and the pixel-readback
  assumption (getImageData can't see composited output)

## Candidate upstream items (not bugs — questions/feedback)

- **WICG spec question:** is `drawElementImage` output intended to be excluded
  from `getImageData`? (Confirmed layer-composited in 152; sensible, but undocumented.)
- **Feature-completeness:** `captureElementImage` is absent in 152 — track for
  future builds. (`texElementImage2D` and WebGPU `copyElementImageToTexture` are
  both present.)
- **DX:** `layoutsubtree` can't be feature-detected — worth reflecting as an IDL
  property so integrators can detect support.

## Still needs a human (manual checklist)

5.10, 5.16, 5.17, 6.2 fully; plus the interaction/motion halves of 5.2 (bridge-off),
5.4 (caret/IME/find-in-page), 5.5 (flicker motion), 5.11 (tearing), 5.12 (keyframes
freeze). See `docs/MANUAL-CHECKLIST.md`.
