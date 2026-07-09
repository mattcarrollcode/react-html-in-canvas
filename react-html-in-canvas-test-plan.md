# Test Plan: React + HTML-in-Canvas (Chrome Origin Trial)

**Status:** ✅ Executed against Chrome Canary 152 (2026-07-08) · **Last updated:** 2026-07-08
> **Results:** All 23 tests built + run; a 24th assertion-based **conformance
> suite** (16 pass / 0 fail / 2 skip) found **zero React bugs and zero Chrome
> bugs**. One characterized finding (drawn output isn't `getImageData`-observable —
> composited as a layer). See `docs/RESULTS.md` for the scorecard,
> `docs/COMPATIBILITY.md` for the matrix + verdict, and `docs/CONFORMANCE.md` for
> the oracle suite. Run it yourself: `npm run test:canary && npm run report`.
**Feature under test:** Chrome "HTML in Canvas" — drawing live DOM into a 2D/WebGL/WebGPU canvas
**Reference:** https://developer.chrome.com/blog/html-in-canvas-origin-trial · WICG repo: `WICG/canvas-place-element`

---

## 1. Objective

Determine **how well React works when its rendered DOM is drawn into a `<canvas>`** via the HTML-in-Canvas API, and produce a concrete list of what works, what breaks, and what workarounds are needed.

The central tension this plan probes:

> HTML-in-Canvas requires an **imperative paint loop** (`onpaint` → `drawElementImage()` → write the returned transform back to `element.style.transform`). React owns the DOM, its style, its update timing, and its (delegated, synthetic) event system. These two ownership models collide. This plan maps exactly where.

### Key questions
1. Does a React subtree **render** correctly when drawn into a canvas?
2. Do React **re-renders repaint** the canvas — automatically, or only with a manual `requestPaint()` bridge?
3. Does React's **synthetic event system** still receive events for a drawn (transform-mapped) subtree?
4. Do **controlled inputs / forms** (the headline use case) survive the full type→onChange→re-render→repaint loop?
5. Does the **transform write-back** fight React's control of `style`?
6. Does **DOM measurement** (`getBoundingClientRect`, refs, popovers, virtualization) return usable values?
7. Does **react-three-fiber + `THREE.HTMLTexture`** compose (React DOM as a texture on a 3D mesh)?

---

## 2. Background: the API surface (as of Chrome 148–150 / Canary 149)

> ⚠️ **Names are unstable.** The blog and repo use `drawElementImage`, but the repo is named `canvas-place-element` and Chrome states "details might change." **Feature-detect every symbol** (see §4) rather than hard-coding.

| Concern | Symbol | Notes |
|---|---|---|
| Opt-in | `<canvas layoutsubtree>` | Canvas children get layout, hit-testing, a11y exposure; direct children gain a stacking context + paint containment |
| Draw (2D) | `ctx.drawElementImage(element, dx, dy[, dw, dh][, sx, sy, sw, sh])` | Returns a `DOMMatrix`; **must** be applied to `element.style.transform` for event/hit mapping |
| Snapshot | `ctx.captureElementImage(element)` → `ElementImage` | Transferable; for OffscreenCanvas / workers |
| Transform (3D) | `canvas.getElementTransform(element, drawTransform)` | Returns a CSS transform from an MVP-style matrix |
| WebGL | `gl.texElementImage2D(...)` | Like `texImage2D`, source is a DOM element |
| WebGPU | `queue.copyElementImageToTexture(...)` | Analogous to `copyExternalImageToTexture` |
| Repaint | `canvas.requestPaint()` | One-shot, "analogous to `requestAnimationFrame()`" |
| Event | `canvas.onpaint` / `'paint'` event | `PaintEvent.changedElements` lists what changed |

**Known platform limits (baseline, not React-specific):**
- ❌ No **cross-origin iframe** content (security/privacy).
- ⚠️ Painting is **JS-driven** — scrolling/animation inside the drawn content cannot update independently of JS.
- ⚠️ Origin-trial quality: crashes, blur (DPR), and API churn expected.

---

## 3. Environment setup

### 3.1 Browser
- Install **Chrome Canary** (≥ 149).
- Enable `chrome://flags/#canvas-draw-element` → **Enabled** → relaunch.
- (Optional, for real-origin testing) register an **Origin Trial** token for the test host and add the `<meta http-equiv="origin-trial">` tag.
- Keep a **stable Chrome** side-by-side as the "DOM-only" control.

### 3.2 Test app matrix
Test across React versions/modes, because timing/batching differs:

| Axis | Values |
|---|---|
| React | **18.3** and **19.x** |
| Mode | `StrictMode` on/off |
| Build | dev **and** production |
| Root style | (a) `createRoot` **inside** canvas subtree · (b) `createPortal` into a canvas child · (c) external root, node referenced |
| Renderer | react-dom · **react-three-fiber** (for the 3D track) |

### 3.3 Tooling
- Vite + React (fast HMR for iteration).
- A tiny harness (below) with a **feature-detect gate**, a **DPR-correct canvas**, a **paint bridge**, and an **event/repaint counter overlay**.
- React DevTools + Chrome DevTools (also a test target — can they inspect drawn content?).
- Record: FPS, paint counts, event counts, console errors, screenshots/video.

---

## 4. Harness scaffold (reference implementation)

```html
<canvas id="stage" style="width:480px;height:320px" layoutsubtree>
  <!-- React renders here (root or portal target) -->
  <div id="react-host"></div>
</canvas>
```

```js
// feature-detect.js — never hard-code names
export function detectHtmlInCanvas() {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  return {
    layoutsubtree: 'layoutsubtree' in c || c.hasAttribute?.('layoutsubtree') !== undefined,
    draw:
      ctx && ('drawElementImage' in ctx ? 'drawElementImage'
            : 'drawElement' in ctx ? 'drawElement'
            : 'placeElement' in ctx ? 'placeElement' : null),
    requestPaint: 'requestPaint' in c,
    onpaint: 'onpaint' in c,
    capture: ctx && 'captureElementImage' in ctx,
  };
}
```

```jsx
// PaintBridge.jsx — the crux of React integration
// 1) runs after EVERY React commit, 2) asks the browser to repaint,
// 3) draws in onpaint, 4) writes the transform back WITHOUT React clobbering it.
import { useLayoutEffect, useRef } from 'react';

export function usePaintBridge(canvasRef, elementRef) {
  // fires on every commit (no dep array) -> request a repaint
  useLayoutEffect(() => { canvasRef.current?.requestPaint?.(); });

  useLayoutEffect(() => {
    const canvas = canvasRef.current, el = elementRef.current;
    if (!canvas || !el) return;
    const ctx = canvas.getContext('2d');
    const onPaint = () => {
      ctx.reset();
      const t = ctx.drawElementImage(el, 0, 0);      // returns DOMMatrix
      el.style.transform = t.toString();              // write-back (see Test 5.5)
    };
    canvas.addEventListener('paint', onPaint);
    return () => canvas.removeEventListener('paint', onPaint);
  }, [canvasRef, elementRef]);
}
```

> The **element we draw must be one React does not set `style.transform` on** — otherwise the next commit overwrites the write-back. Test 5.5 stresses exactly this.

---

## 5. Test matrix

Each test: **Hypothesis → Method → Pass signal → Failure signals → Data to capture.** Priority: 🔴 must-pass · 🟠 important · 🟡 nice-to-know.

### 5.1 🔴 Static render fidelity
- **Hypothesis:** A React-rendered subtree draws pixel-faithfully into the canvas.
- **Method:** Render a component with text, flexbox, images, borders, box-shadow, a web font, `emoji`, and RTL text. Draw once. Compare against the same DOM rendered normally (stable Chrome control) via screenshot diff.
- **Pass:** Visual match within DPR tolerance; crisp text at `devicePixelContentBoxSize`.
- **Failure:** Blur (DPR mis-size), missing fonts/images (async load not repainted), clipped shadows, wrong RTL.
- **Capture:** Side-by-side screenshots, DPR value, diff %.

### 5.2 🔴 Re-render → repaint propagation
- **Hypothesis:** A React state change that mutates the DOM causes the canvas to update.
- **Method:** Button increments a counter shown in the drawn subtree. Test **with** the `usePaintBridge` (manual `requestPaint`) and **without** it (rely on browser auto-firing `paint` on DOM mutation).
- **Pass:** Canvas reflects new value each click.
- **Failure:** Stale canvas without manual bridge (⇒ React needs an explicit commit→`requestPaint` hook — a key finding); double-paint/flicker; missed paints under rapid updates (batching).
- **Capture:** Paint-event count vs. React commit count (instrument via `useEffect`), latency click→pixel.

### 5.3 🔴 Async content settling
- **Hypothesis:** Content that resolves after commit (image `onload`, web-font swap, `Suspense` resolve, data fetch) repaints.
- **Method:** Render an `<img>` with a slow source; a `Suspense` boundary resolving after 1s; a late `setState`.
- **Pass:** Canvas updates when each settles.
- **Failure:** Element drawn before load appears blank forever (no repaint trigger) — likely needs `img.onload → requestPaint`. Note which sources auto-repaint vs. need a manual nudge.

### 5.4 🔴 Controlled inputs & forms (headline use case)
- **Hypothesis:** The full loop **type → DOM input event → React `onChange` → setState → re-render → repaint** works for controlled inputs.
- **Method:** Controlled `<input>`, `<textarea>`, `<select>`, checkbox, radio inside the drawn subtree. Type, paste, select-all, use native right-click menu. Test IME/composition (`onCompositionStart/End`) and an uncontrolled input as control.
- **Pass:** Characters appear; caret correct; `onChange` fires; native selection/copy/paste and find-in-page work over the drawn text.
- **Failure:** Controlled value lags/resets (repaint vs. React state race); caret misplaced under transform; composition events dropped; selection maps to wrong glyphs.
- **Capture:** Keystroke→pixel latency; onChange fire count; screen recording of caret.

### 5.5 🔴 Transform write-back vs. React style ownership
- **Hypothesis:** Writing `element.style.transform` from `onpaint` conflicts with React re-renders.
- **Method:** Three variants:
  1. Draw a wrapper element React **never** styles (recommended pattern).
  2. Draw an element whose component **also sets** `style={{transform: ...}}` — expect a fight.
  3. Draw an element with a React `style` prop but **no** transform key.
- **Pass:** Variant 1 stable; the plan documents which variants break.
- **Failure:** Variant 2/3 flicker or "jump to origin" as React commit overwrites the write-back before next paint.
- **Capture:** Note the safe pattern; whether `getElementTransform` + a CSS variable avoids the conflict.

### 5.6 🔴 Event hit-testing under transform
- **Hypothesis:** Clicks/hover/focus land on the correct drawn element even when drawn ≠ layout position.
- **Method:** Draw the subtree offset from its layout box (e.g., `drawElementImage(el, 200, 120)`). Place multiple interactive targets (overlapping z, small hit areas). Click/hover each; drag; check `onPointerMove` coords, `event.target`, `clientX/Y` inside React handlers.
- **Pass:** React handlers fire on the **visually** correct target; coordinates usable.
- **Failure:** Off-by-transform hits; hover state stuck; wrong target; pointer coords in layout space not draw space.
- **Capture:** Grid-of-buttons hit accuracy; coordinate delta (reported vs. visual).

### 5.7 🟠 React event delegation & root placement
- **Hypothesis:** React 17+ delegated listeners (attached to the **React root container**) still receive bubbled events from a drawn subtree.
- **Method:** Compare root strategies: (a) `createRoot` on a node **inside** `<canvas>`; (b) `createPortal` from an **outside** root into a canvas child (listeners live on the outside container — do canvas-mapped events bubble to it?); (c) nested/multiple roots.
- **Pass:** `onClick` etc. fire in all strategies, or the working strategies are clearly identified.
- **Failure:** Portal case drops events (bubble path broken by canvas boundary); `stopPropagation` behaves differently; document-level libraries (e.g., outside-click) misfire.
- **Capture:** Event-fired matrix per root strategy.

### 5.8 🟠 DOM measurement correctness
- **Hypothesis:** `getBoundingClientRect`, `IntersectionObserver`, `ResizeObserver`, and ref-based measurement return values matching the **drawn** position.
- **Method:** Popover/tooltip lib (or hand-rolled) that positions by `getBoundingClientRect`; a virtualized list (`react-window`); an `IntersectionObserver` visibility check.
- **Pass:** Overlays land on the visual element; virtualization computes correct row window.
- **Failure (expected):** Rect reflects **layout** box (origin/offscreen), not draw box ⇒ popovers appear in wrong place; IO reports wrong visibility. Document the gap and any transform-compensation workaround.
- **Capture:** rect (layout) vs. visual position delta; list of libs that break.

### 5.9 🟠 Focus, tab order, selection
- **Hypothesis:** Keyboard focus, tab order, `ref.focus()`, and text selection work on drawn content.
- **Method:** Multi-field form; `Tab`/`Shift+Tab`; programmatic `inputRef.current.focus()`; drag-select text; `Ctrl/Cmd+F` find-in-page.
- **Pass:** Focus ring visible at draw position; tab order sane; find-in-page highlights.
- **Failure:** Focus ring at layout box; selection anchors wrong; find-in-page can't locate text.

### 5.10 🟠 StrictMode / dev vs prod
- **Hypothesis:** StrictMode double-invoke (effects mount→unmount→mount) doesn't break the paint bridge (double listeners, double `requestPaint`).
- **Method:** Toggle StrictMode; dev vs prod build; watch for duplicate `paint` listeners or leaked handlers.
- **Failure:** Listener leak (paint fires N×), console warnings, effect-cleanup gaps.

### 5.11 🟠 Concurrent React features
- **Hypothesis:** `useTransition`, `startTransition`, automatic batching, and `Suspense` fallback swaps repaint correctly.
- **Method:** A transition-driven filter over a large list; suspense fallback ↔ content swap; rapid batched setStates.
- **Failure:** Tearing between committed DOM and painted pixels; missed intermediate paints; fallback not drawn.
- **Capture:** commit count vs. paint count under transitions.

### 5.12 🟡 CSS-in-JS & styling systems
- **Hypothesis:** Runtime-injected styles (styled-components, Emotion), CSS Modules, Tailwind, and CSS custom properties render in canvas.
- **Method:** One component per styling system inside the drawn subtree; include a `@keyframes` animation (expect it not to animate independently of JS).
- **Failure:** Injected `<style>` in `<head>` not applied to drawn subtree; animations frozen (expected — JS-driven paint); pseudo-elements/`::before` missing.

### 5.13 🟡 Portals, providers & context across the boundary
- **Hypothesis:** Context (Router, Redux, Theme) flows through a `createPortal` into the canvas child.
- **Method:** Wrap app in providers; portal a consumer into the canvas; navigate via React Router inside drawn content.
- **Failure:** Context lost; router links don't update; nested portals (modal from within drawn content) misbehave.

### 5.14 🟡 Animation & continuous paint
- **Hypothesis:** React-driven animation (`requestAnimationFrame` + setState, or Framer Motion) can drive a continuous `requestPaint` loop at acceptable FPS.
- **Method:** 60fps spring animation in the drawn subtree; measure FPS and main-thread cost of per-frame `drawElementImage`.
- **Capture:** FPS, dropped frames, CPU; compare vs. same animation as plain DOM.

### 5.15 🟡 Multiple elements & `changedElements`
- **Hypothesis:** Drawing several React-managed children and using `PaintEvent.changedElements` enables partial redraws.
- **Method:** Draw 3 independent components; mutate one; inspect `changedElements`; redraw only the changed one.
- **Capture:** Does `changedElements` correctly scope React's mutations?

### 5.16 🟡 Accessibility tree
- **Hypothesis:** React-authored ARIA (roles, `aria-*`, labels) is exposed via `layoutsubtree` to the a11y tree.
- **Method:** Component with roles/labels; inspect Chrome a11y pane; run a screen reader smoke test.
- **Failure:** Nodes missing from a11y tree; labels dropped.

### 5.17 🟡 DevTools inspectability
- **Hypothesis:** React DevTools and Chrome Elements/inspect work on drawn content.
- **Method:** Select a drawn component in React DevTools; "inspect element" from canvas; edit props/styles live.
- **Capture:** What's inspectable vs. opaque.

### 5.18 🟡 OffscreenCanvas / worker (`captureElementImage`)
- **Hypothesis:** `captureElementImage` snapshots a React subtree for transfer to a worker/OffscreenCanvas.
- **Method:** Capture a rendered component, transfer, draw in worker.
- **Failure:** Live interactivity lost (snapshot only) — document as expected; note staleness handling.

---

## 6. react-three-fiber / WebGL track (3D)

The Three.js integration (`THREE.HTMLTexture`, pass a DOM element as `material.map`) makes **react-three-fiber (R3F)** the highest-value 3D test: React DOM textured onto a 3D mesh, inside a React renderer.

- **6.1 🔴 R3F baseline:** Render a React DOM panel as `THREE.HTMLTexture` on a mesh in an R3F `<Canvas>`. Confirm it appears and updates when the DOM's React state changes (drive `texture.needsUpdate` / `requestPaint` from a commit effect).
- **6.2 🟠 Interaction:** Can pointer events on the 3D mesh be mapped back (via `getElementTransform` / MVP → `DOMMatrix`) to hit the underlying React handlers? Expect this to be the hardest part — document the gap.
- **6.3 🟠 Texture update timing:** R3F render loop (`useFrame`) vs. React DOM commit vs. `paint` event — who drives updates, and do they tear?
- **6.4 🟡 WebGPU path:** Repeat 6.1 with `copyElementImageToTexture` if a WebGPU R3F/three path is available.
- **6.5 🟡 Perf:** Cost of per-frame element→texture upload at various panel sizes.

---

## 7. Known-risk hypotheses (predictions to confirm/refute)

1. **Repaint is not automatic for all React updates** → an explicit commit→`requestPaint` bridge is required (Test 5.2/5.3).
2. **Transform write-back fights React `style`** unless you draw an element React never styles (Test 5.5).
3. **Measurement APIs return layout-space, not draw-space** → popovers/tooltips/virtualization misposition (Test 5.8).
4. **Portal root + canvas boundary may break event bubbling** to React's delegated root listener (Test 5.7).
5. **3D interaction (R3F) round-trip hit-testing** is largely unsolved (Test 6.2).
6. **CSS animations freeze** (JS-driven paint) — only JS/React-driven animation loops work (Test 5.12/5.14).
7. **StrictMode double-mount** can leak paint listeners if cleanup is sloppy (Test 5.10).

---

## 8. Results template (per test)

```
### Test <id> — <name>
- Env: React <ver> · <Strict on/off> · <dev/prod> · <root strategy> · Canary <build>
- Result: ✅ works / ⚠️ works with workaround / ❌ broken / 🚫 crash
- Evidence: <screenshot/video/console/counter link>
- Workaround: <if any>
- API notes / spec bug: <symbol churn, unexpected behavior>
- Filed: <WICG issue / crbug link>
```

Roll up into a **compatibility matrix** (feature × React-concern → ✅/⚠️/❌) and a short **"Can you ship React in a canvas today?"** verdict.

---

## 9. Phasing

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 — Setup | §3 env, §4 harness, feature-detect | Harness draws a static React node (5.1) |
| 1 — Core loop | 5.2, 5.3, 5.5 (render→repaint→transform) | Reliable repaint pattern documented |
| 2 — Interaction | 5.4, 5.6, 5.7, 5.9 (inputs, events, focus) | Forms usable or gaps documented |
| 3 — Real-world | 5.8, 5.10–5.13 (measure, concurrent, styling, context) | Library-compat list produced |
| 4 — 3D | §6 R3F / WebGL / WebGPU | R3F render confirmed; interaction gap characterized |
| 5 — Polish | 5.14–5.18 (perf, a11y, devtools, offscreen) | Full matrix + verdict + filed issues |

---

## 10. Deliverables
1. This plan + a runnable **Vite harness** repo (feature-gated).
2. **Compatibility matrix** and per-test results (§8).
3. **"Recommended React integration pattern"** writeup (paint bridge, safe transform element, repaint triggers).
4. **Filed WICG/crbug issues** for each React-specific breakage.
5. Go/no-go **verdict** for React-in-canvas use cases (2D panels; 3D textured UI).

---

## 11. References
- Chrome blog — *HTML in Canvas* origin trial: https://developer.chrome.com/blog/html-in-canvas-origin-trial
- WICG explainer/spec: `WICG/canvas-place-element`
- Flag: `chrome://flags/#canvas-draw-element` (Chrome Canary ≥149)
- Three.js `THREE.HTMLTexture` (experimental) · PlayCanvas `htmlTexture.setSource` / `requestPaint`
- react-three-fiber docs (3D track)

> **Caveat:** Origin-trial API; symbol names (`drawElementImage` vs. `drawElement`/`placeElement`) and behavior may change. Re-run feature detection (§4) each Canary update.
