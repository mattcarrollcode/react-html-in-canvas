# Findings — React × HTML-in-Canvas conformance

Shareable report for the **Chrome** (HTML-in-Canvas / WICG `canvas-place-element`)
and **React** teams. Produced by an assertion-based conformance harness that runs
oracle checks against the live API; see `docs/CONFORMANCE.md` for methodology and
`README.md` to run it.

**TL;DR:** Across the full battery — API surface, draw geometry, hit-testing,
paint lifecycle, cross-origin security, and 8 React invariants under the paint
bridge — we found **zero React bugs and zero Chrome bugs**. There is **one
spec-clarity question** (F1 — drawn output isn't readable via
`getImageData`/`toDataURL`) and **one feature gap** (F2 — `captureElementImage`
not yet shipped). A third item (F3) was investigated and **resolved as a
detection bug on our side** — the API is present. None are Chrome defects.

## Environment

| | |
|---|---|
| Browser | **Chrome Canary 152.0.7938.0** |
| Flag | `chrome://flags/#canvas-draw-element` = Enabled |
| OS | macOS |
| React | 19 (production build) |
| Resolved 2D draw method | `drawElementImage` |
| Present | `drawElementImage`, `requestPaint`, `onpaint`, `getElementTransform`, WebGL `texElementImage2D`, WebGPU `copyElementImageToTexture`, `PaintEvent.changedElements` |
| Absent | `captureElementImage` (F2) |
| Not IDL-reflected | `layoutsubtree` (attribute required & functional, but `'layoutsubtree' in canvas` is false — see "Other observations") |

Conformance result: **18 pass · 0 fail · 0 error · 1 skip** (the 1 skip is C10,
which is finding F2). Every runnable oracle passed.

Each finding below has: a one-line summary, exact repro steps, a **standalone
single-file HTML reproduction** (no build, no deps — just open in Canary), the
observed vs. expected behavior, impact, and the conformance check that covers it.

---

## F1 — `drawElementImage` output composites as a layer, invisible to `getImageData`/`toDataURL`

- **Type:** spec-clarity question (very likely intended behavior; not a bug).
- **Audience:** Chrome / WICG.
- **Repro:** [`findings/01-layer-compositing.html`](../findings/01-layer-compositing.html)
- **Conformance check:** `C3` (`src/conformance/chromeChecks.js`).

### Summary
A DOM element drawn with `drawElementImage` renders visibly and returns a valid
transform, but its pixels are **not present** in `CanvasRenderingContext2D`
readback (`getImageData`) nor in `HTMLCanvasElement.toDataURL()`. A plain 2D
`fillRect` drawn into the same context in the same paint **is** read back
correctly. The drawn element composites as a **layer**, not into the 2D backing
bitmap.

### Steps to reproduce
1. Canary 152 + flag. Open `findings/01-layer-compositing.html`.
2. The page draws a red 100×100 element at (0,0) and a green 2D `fillRect` at
   (120,120), inside a `paint` event, then samples pixels.

### Observed (Canary 152)
```
returned transform:                         matrix(1, 0, 0, 1, 0, 0)   (draw succeeded)
getImageData over drawn element (30,30):    0,0,0,0                    (transparent)
getImageData over plain 2D fillRect (140,140): 0,255,0,255            (readable)
drawn element present in toDataURL PNG?:     false
canvas visibly shows the red element:        yes
```

### Expected / question
Both are self-consistent, so this is a **documentation/spec question, not a bug**:
> Is `drawElementImage` output *intended* to be excluded from `getImageData` and
> `toDataURL`? If so, can the spec state it explicitly? Layer compositing is the
> sensible design (it's what keeps drawn DOM interactive/accessible/selectable),
> but the exclusion from readback is currently undocumented and surprising.

### Impact
- **Pixel-level verification of drawn content must use a real compositor
  screenshot**, never canvas readback. Test frameworks and visual-regression
  tooling that rely on `toDataURL`/`getImageData` will see blank output.
- Any app logic that reads back drawn regions (e.g. custom hit-testing via pixels,
  thumbnail generation) won't work on drawn elements.
- Interacts with security (see F-note under C8): because drawn content isn't in the
  bitmap, the classic `toDataURL` cross-origin exfiltration vector doesn't apply to
  drawn content at all.

---

## F2 — `captureElementImage` is not present in Canary 152

- **Type:** feature gap (not shipped), not a bug.
- **Audience:** Chrome.
- **Repro:** [`findings/02-captureElementImage.html`](../findings/02-captureElementImage.html)
- **Conformance check:** `C10` (skips with this finding when absent).

### Summary
The explainer / WICG repo describe `captureElementImage(element)` → a transferable
`ElementImage` snapshot for `OffscreenCanvas`/worker transfer. In Canary 152 (flag
on), `drawElementImage` is active but `captureElementImage` is **not present** on
`CanvasRenderingContext2D` (nor its prototype).

### Observed (Canary 152)
```
2D draw method present:                 drawElementImage
'captureElementImage' in ctx:           false
'captureElementImage' on prototype:     false
```

### Expected
`captureElementImage` present and returning an `ElementImage` when the origin
trial is enabled — or explicit confirmation that it's planned-but-unshipped.

### Impact
The OffscreenCanvas/worker snapshot use case can't be implemented or tested until
this ships. Filed to confirm status/roadmap.

---

## F3 — WebGL `texElementImage2D` IS present and callable (resolved: not a gap)

- **Type:** ✅ resolved — the API is present; this is **not** a finding against Chrome.
- **Audience:** informational (three.js / react-three-fiber authors).
- **Repro:** [`findings/03-texElementImage2D.html`](../findings/03-texElementImage2D.html)
- **Conformance check:** `C11`.

### Summary
Two GPU element→texture upload paths are described: WebGL `texElementImage2D` and
WebGPU `GPUQueue.copyElementImageToTexture`. In Canary 152, **both are present** —
`texElementImage2D` exists on `WebGL2RenderingContext`, and WebGPU's
`copyElementImageToTexture` exists on the queue.

> **Correction:** an earlier draft of this report claimed `texElementImage2D` was
> *absent*. That was a **bug in our own feature detection**, not Chrome: the probe
> called `getContext('webgl2')` on a canvas already bound to a `'2d'` context,
> which always returns `null` (a canvas is locked to its first context type). The
> conformance check `C11`, which probes on its own fresh canvas, caught the
> discrepancy and reported `present=true`. Fixed in `src/lib/featureDetect.js`.
> Kept here as a transparency note — and a caution for anyone writing feature
> detection: always probe WebGL on a dedicated canvas.

### Observed (Canary 152, via C11 on a fresh canvas)
```
context=webgl2   texElementImage2D present=true   (webgpu copyElementImageToTexture present=true)
```

### Impact
The DOM-element→texture story is available on **both** WebGL and WebGPU in this
build. (Our 3D tests still run a `CanvasTexture` fallback for a separate reason:
`THREE.HTMLTexture` isn't in three@0.175, so there's no turnkey three.js binding
yet — but the underlying browser upload API exists on both backends.)

---

## Note for the React team

No React finding — this section is a **positive** result. With React's output
driven through the HTML-in-Canvas paint bridge (commit → `requestPaint` → `paint`
→ `drawElementImage` → transform write-back), **all core invariants hold**:

| Check | Invariant | Result |
|---|---|---|
| R1 | automatic batching (3 setStates → 1 commit) | ✅ |
| R2 | effect cleanup on unmount (no leak) | ✅ |
| R3 | StrictMode double-invoke stays balanced | ✅ |
| R4 | controlled input value == committed state | ✅ |
| R5 | layout effects run child→parent | ✅ |
| R6 | keyed reconciliation preserves node identity | ✅ |
| R7 | bounded setState-in-effect converges | ✅ |
| R8 | portals render into target container | ✅ |

The only React-shaped integration hazards are **usage patterns**, not React bugs,
and all have clean workarounds (documented in `docs/INTEGRATION-PATTERN.md`):
- Repaint isn't automatic on commit — bridge every commit to `requestPaint`.
- The transform write-back fights `style.transform` if React owns it — draw a
  wrapper React never transforms.
- `getBoundingClientRect` correctly reports the **drawn** position (draw-space)
  because the transform is written back — so popovers/measurement work.

## Other observations (not filed as findings)

- **`layoutsubtree` isn't feature-detectable.** It's a *required* attribute for
  `drawElementImage` (throws without it), but `'layoutsubtree' in canvas` is
  `false` (not IDL-reflected) and `setAttribute`+`hasAttribute` is a false-positive
  in every browser. Consumers must set the attribute unconditionally. A reflected
  IDL property would let integrators detect support. *(Minor DX suggestion.)*
- **Draw only works inside a `paint` cycle.** Calling `drawElementImage` /
  `getElementTransform` synchronously (outside `onpaint`) throws `"No cached paint
  record for element"`. Sensible, but worth an explicit line in the docs.
- **Cross-origin security (C8) passes.** A magenta fixture served on a second
  origin, drawn into the canvas, produced no leaked pixels via `toDataURL` (and per
  F1 the drawn content isn't in the bitmap anyway). No readback leak vector. The
  residual, unverified vector is purely *visual* (does cross-origin content render
  on screen — it shouldn't), which needs a compositor screenshot to confirm.

## How to reproduce all of this

```bash
# Automated (drives real Canary, runs the whole suite incl. C3/C10/C11/C8):
npm install && npm run test:canary && npm run report
#   → captures/REPORT.md has the conformance table + per-check diagnostics.

# Or open the standalone repros directly in Canary (flag on), no build:
open -a "Google Chrome Canary" findings/01-layer-compositing.html
open -a "Google Chrome Canary" findings/02-captureElementImage.html
open -a "Google Chrome Canary" findings/03-texElementImage2D.html
```

Each standalone repro renders its own **pass/fail/gap verdict** and a diagnostic
table, and self-updates its conclusion if the behavior changes in a future build
(e.g. if `captureElementImage` ships, F2's page says so).
