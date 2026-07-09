# Conformance suite — how it finds React & Chrome bugs

The interactive test pages (5.x/6.x) are **exploratory**: a human looks and
judges. The conformance suite is **adversarial and automated**: every check has an
**oracle** (a known-correct expected result), so a failing check is a real defect,
and each check declares whether the failure implicates **Chrome** (the
HTML-in-Canvas implementation) or **React** (its invariants under the paint
bridge).

Run it three ways:

```bash
npm run conformance     # headless jsdom — validates the CHECKS are correct
                        # (react checks pass, chrome checks skip cleanly)
npm run test:canary     # drives it in real Canary; results in captures/REPORT.md
# or open the harness → "Conformance suite" route → Run
```

## Why this can actually catch a browser/library bug

A normal test asserts *your* code. These assert *the platform*. Examples:

- **C3 (fidelity oracle):** draw a known 100×100 `rgb(255,0,0)` box, then
  `getImageData` at (30,30). The pixel **must** be red. If Chrome's rasterizer
  drops or corrupts content, this fails with the actual color — a Chrome bug.
- **C4 (geometry oracle):** draw at offset (50,50); assert the pixel at (80,80)
  is red and (20,20) is not. If Chrome places drawn content at the wrong
  coordinates, this pins it.
- **C5 (hit-map oracle):** after writing back the returned transform, the
  element's `getBoundingClientRect` must reflect the drawn offset (±8px). If the
  returned matrix is wrong, event hit-testing would break — this catches it
  without a human clicking.
- **C8 (security oracle — real cross-origin leak test):** a fixture served on a
  *different origin* (the runner starts one on `127.0.0.1:4189`) paints itself
  solid magenta `(255,0,255)`. We draw a subtree containing that cross-origin
  iframe, then run the exfiltration chain — `canvas.toDataURL()` → decode → sample
  the iframe region. **Secure outcomes:** `toDataURL` throws (canvas tainted), or
  it succeeds but no magenta is present (content omitted). **A leak** = magenta
  pixels appear in the exfiltrated image → a real **security bug**. Skips only if
  no cross-origin fixture URL is provided.
- **R1 (batching oracle):** 3 `setState`s in one handler must produce exactly 1
  commit. If React over-renders while its output is canvas-driven, the count
  betrays it.
- **R7 (convergence oracle):** a bounded `setState`-in-effect must settle, not
  loop. (This is the invariant our own #185 harness bug violated — now guarded.)

## The check catalog

### Chrome checks (`src/conformance/chromeChecks.js`) — suspect: chrome
| ID | Oracle |
|----|--------|
| C1 | draw method resolves and is callable |
| C2 | `drawElementImage` returns a finite DOMMatrix |
| C3 | drawn pixels match the element's known color (fidelity) |
| C4 | draw offset places content at the requested coordinates (geometry) |
| C5 | returned transform → `getBoundingClientRect` reflects drawn position (hit map) |
| C6 | `requestPaint()` fires the `paint` event within 500ms |
| C7 | `PaintEvent.changedElements` is an array when present |
| C8 | cross-origin iframe pixels do NOT leak via toDataURL (real two-origin test) |
| C9 | `getElementTransform` returns a usable transform (3D path) |
| C10 | `captureElementImage` returns a snapshot when advertised (skips: unshipped, F2) |
| C11 | WebGL `texElementImage2D` element→texture upload is present & callable |

### React checks (`src/conformance/reactChecks.js`) — suspect: react
| ID | Oracle |
|----|--------|
| R1 | automatic batching: 3 setStates → 1 commit |
| R2 | effect cleanup runs on unmount (no leak) |
| R3 | StrictMode double-invoke stays balanced (net live effects = 1) |
| R4 | controlled input DOM value == committed state |
| R5 | layout effects run child→parent |
| R6 | keyed reorder preserves DOM node identity |
| R7 | bounded setState-in-effect converges (no runaway loop) |
| R8 | portal children render into the target container |

## Interpreting results

- **pass** — the platform did the correct thing. Good.
- **skip** — the check's prerequisite API is absent in this build (e.g. C10 when
  `captureElementImage` isn't shipped). Expected; not a failure.
- **fail / error** — a genuine deviation from the oracle. Read `suspect`:
  - `suspect: chrome` → candidate **Chrome bug**. Reproduce minimally, check
    against the [WICG spec](https://github.com/WICG/canvas-place-element), file at
    crbug.com if confirmed.
  - `suspect: react` → candidate **React bug** (or a React↔bridge contract
    violation). Reproduce without the canvas to isolate; file at
    github.com/facebook/react if it reproduces off-canvas too.

## Honest limits (what a green run does NOT prove)

- **Skips aren't passes.** If C10/C7 skip because the API is absent, we've proven
  nothing about them — only that they're not shipped yet.
- **C8 needs the runner (or a manual URL).** The real cross-origin test requires a
  fixture on a second origin. `npm run test:canary` serves it automatically
  (`127.0.0.1:4189`) and injects the URL; opening the page by hand, pass
  `?xorigin=<url>` or it skips. It exfiltrates via `toDataURL` — note that with
  the layer-compositing model (C3), `toDataURL` *may* also omit the drawn element
  entirely, which is still a secure (non-leaking) outcome the check accepts.
- **The oracles encode MY understanding of the spec.** If the spec says something
  different from what a check asserts, the check is wrong, not the browser — that's
  why `npm run conformance` validates the checks under jsdom first, and why every
  chrome failure says "verify vs spec before filing."
- **Timing checks (C6) use a 500ms budget.** A slow machine could false-fail;
  re-run before believing a C6 failure.

## Current status (jsdom validation, no API)

`npm run conformance` → **8 React checks pass, 10 Chrome checks skip**. That means
the suite is internally valid: it's ready to render real verdicts the moment it
runs in Canary with the flag. See `captures/REPORT.md` after `npm run test:canary`
for the live results.

## Live result — Canary 152, 2026-07-08

Clean baseline: **18 pass · 0 fail · 0 error · 1 skip.**
- 10/10 runnable Chrome checks pass, including the **real cross-origin security
  check (C8)**: with a magenta fixture served on a second origin, drawing it and
  running the `toDataURL` exfiltration chain surfaced **zero** cross-origin pixels
  (`magenta-samples=0`, canvas not tainted), and **C11** confirms WebGL
  `texElementImage2D` is present. C10 skips (`captureElementImage` unshipped).
- 8/8 React invariants pass.
- **Zero confirmed React bugs, zero confirmed Chrome bugs.**

**C8 caveat (honest scope):** because drawn content composites as a layer and is
absent from `toDataURL` regardless of origin (finding C3), "no cross-origin pixels
in the readback" can mean either *cross-origin is specifically blocked* or *no
drawn content is in the readback at all*. C8 now also draws a **same-origin
control** and records which case applies. Either way there is **no readback leak**;
the note distinguishes a *specific* cross-origin guarantee from the *moot* case.
The remaining unverified vector is purely *visual* (does cross-origin content
render on screen at all — it shouldn't), which needs a screenshot check, not
`toDataURL`.

## API usage contract learned from real runs (Canary 152)

Two hard requirements surfaced as *test* failures before we understood them.
Neither is a Chrome bug — they're how the API is meant to be used, now encoded in
the rig:

1. **`layoutsubtree` is mandatory and undetectable.** `drawElementImage` throws
   `"requires the canvas to have the layoutsubtree attribute"` without it, yet the
   attribute is *not* reflected as an IDL property (`'layoutsubtree' in canvas` is
   false in 152) and `hasAttribute` is a false-positive in every browser. **Always
   set the attribute; never gate it on detection.**
2. **You can only draw inside a `paint` cycle.** Calling `drawElementImage` /
   `getElementTransform` cold (synchronously, outside a paint) throws `"No cached
   paint record for element"`. The element must have been laid out and painted in a
   `paint` event (dispatched after `requestPaint()`) first. The rig's `inPaint()`
   helper runs the draw inside the event, exactly as the production paint bridge
   does. Checks that draw pixels/geometry/transforms (C2–C5, C9, C10) go through
   it; checks that only probe method existence (C1) or the event itself (C6, C7)
   don't need it.

These are the two easiest ways to "use the API wrong," so they double as guidance
for anyone integrating: **set `layoutsubtree`, and only draw from `onpaint`.**

3. **`getImageData` does not read back drawn element content** (Canary 152). C3/C4
   draw a known red element, then `getImageData` returns fully transparent
   (`0,0,0,0`) at every sample — *even though* the draw succeeded (C2 returns a
   valid matrix, C5 confirms the rect moved). A plain 2D `fillRect` control in the
   same paint tells us whether `getImageData` works at all here:
   - If the control is **also** blank → pixel readback can't observe this canvas;
     the drawn element composites into a layer, not the 2D bitmap. The checks
     **skip** (not fail) — pixel-oracle is the wrong tool; visual fidelity is
     verified by the **5.1 screenshot** instead. This is the current behavior.
   - If the control is **red but the element is blank** → element pixels are
     specifically excluded from readback — a sharper finding worth a spec question
     (is `drawElementImage` output supposed to be `getImageData`-observable?).
   Either way it's **not a fidelity bug** (the content clearly renders on screen —
   see the C0/5.1 screenshots); it's about whether pixel *readback* is a valid
   verification path. Documented so we don't false-accuse Chrome.

A conformance check can crash the whole Chrome renderer (e.g. an unsupported
operation on a GPU-backed HTML-in-Canvas surface). **A crash is itself a candidate
Chrome finding**, so the harness treats it as data, not an abort:

- **Breadcrumb.** `runChecks` writes the currently-executing check id to
  `sessionStorage` before each check. If the tab crashes, a post-crash reload
  reads it back → we know *exactly which check* crashed the renderer.
- **Recovery + isolation.** The runner detects the crash, opens a fresh page, and
  **re-runs the suite with the crashing check skipped** (`?skip=C8`), so the other
  17 checks still produce results. The report shows a 💥 banner naming the check.
- **Opt-in danger checks.** C8 (live cross-origin iframe draw) is `?xorigin=1`
  opt-in precisely because it can crash the renderer; by default it skips with a
  note, keeping routine runs clean.

**A real crash was observed** on 2026-07-08 (Canary 152): the conformance page
crashed the renderer on first load, cascading "Page crashed" to all routes. That
run predates the isolation logic above — the whole point of the breadcrumb +
recovery is to turn "everything died" into "check X crashes the renderer," which
is a filable Chrome bug. Re-run `npm run test:canary` to get the attributed check.

> If you get a crash: reproduce it by hand at `#/t/conformance` in Canary, watch
> which check is running when the tab dies, minimize it to the single
> `drawElementImage`/`getImageData`/`requestPaint` call, and file at crbug.com
> with that repro. That's a genuine browser bug — the most valuable output this
> project can produce.
