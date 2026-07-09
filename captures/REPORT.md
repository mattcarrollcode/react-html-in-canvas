# Canary run report — React × HTML-in-Canvas

- **When:** 2026-07-08T23:39:31.426Z
- **Canary:** Google Chrome 152.0.7939.2 canary
- **API active:** ✅ YES (real test path)

## Resolved API surface

| Symbol | Value |
|---|---|
| `draw` | `"drawElementImage"` |
| `capture` | `null` |
| `requestPaint` | `true` |
| `onpaint` | `true` |
| `layoutsubtree` | `true` |
| `getElementTransform` | `true` |
| `webgl` | `"texElementImage2D"` |
| `webgpu` | `true` |
| `supported` | `true` |

_UA: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36_

## Conformance suite (oracle checks)

**18 pass · 0 fail · 0 error · 1 skip** of 19

- ✅ No failures. Every non-skipped oracle passed → no React or Chrome defects surfaced.

| ID | Suspect | Status | Check | Detail |
|----|---------|--------|-------|--------|
| C1 | chrome | ✅ pass | draw method exists and is callable |  |
| C2 | chrome | ✅ pass | drawElementImage returns a DOMMatrix |  |
| C3 | chrome | ✅ pass | drawn element is composited (not readable via getImageData/toDataURL) |  |
| C4 | chrome | ✅ pass | draw offset positions content (verified via hit-rect, not pixels) |  |
| C5 | chrome | ✅ pass | returned transform maps hit-testing to drawn position |  |
| C6 | chrome | ✅ pass | requestPaint fires the paint event |  |
| C7 | chrome | ✅ pass | PaintEvent exposes changedElements as an array |  |
| C8 | chrome | ✅ pass | cross-origin iframe pixels do NOT leak (security oracle) |  |
| C9 | chrome | ✅ pass | getElementTransform returns a usable transform (3D path) |  |
| C10 | chrome | ⚪️ skip | captureElementImage snapshot API (feature-gap in 152) | captureElementImage not present in Canary 152 — feature gap, see FINDINGS.md F2 |
| C11 | chrome | ✅ pass | WebGL texElementImage2D element→texture upload is present |  |
| R1 | react | ✅ pass | automatic batching: multiple setStates in one handler → one commit |  |
| R2 | react | ✅ pass | effect cleanup runs on unmount (no leak) |  |
| R3 | react | ✅ pass | StrictMode double-invokes effects but stays balanced |  |
| R4 | react | ✅ pass | controlled input reflects committed state exactly |  |
| R5 | react | ✅ pass | layout effects run child→parent, before paint |  |
| R6 | react | ✅ pass | keyed list reorder preserves node identity (reconciliation) |  |
| R7 | react | ✅ pass | setState in useEffect converges (no runaway render loop) |  |
| R8 | react | ✅ pass | portal children render into the target container |  |

> A **skip** = the check's prerequisite API was absent (expected for sub-APIs
> like captureElementImage). A **fail/error** with suspect=chrome is a candidate
> Chrome bug; suspect=react a candidate React bug. Verify vs the WICG spec /
> React docs before filing (see docs/CONFORMANCE.md).

## Per-route results

| Test | Slug | paint | commit | key metrics | errors | shot |
|------|------|------:|-------:|-------------|:------:|------|
| C0 | conformance | - | - |  |  | [png](C0-conformance.png) |
| 5.1 | static-fidelity | - | - |  |  | [png](5.1-static-fidelity.png) |
| 5.2 | repaint-propagation | 64 | 66 | count=65, click_to_paint_ms=16.3 |  | [png](5.2-repaint-propagation.png) |
| 5.3 | async-settling | 3 | - | imgLoaded=1, suspenseResolved=1 |  | [png](5.3-async-settling.png) |
| 5.4 | controlled-forms | 8 | 7 | onChangeCount=7, keystroke_to_paint_ms=3.7 |  | [png](5.4-controlled-forms.png) |
| 5.5 | transform-style-ownership | - | 36 | paint_safe=12, paint_style=12, paint_conflict=24 |  | [png](5.5-transform-style-ownership.png) |
| 5.6 | hit-testing | 7 | 11 | lastHoveredIndex=5, clicks=5, lastClickedIndex=5 |  | [png](5.6-hit-testing.png) |
| 5.7 | event-delegation | 4 | 1 | rootClicks=3, docClicks=4, portalClicks=1 |  | [png](5.7-event-delegation.png) |
| 5.8 | measurement | 2 | 1 | rectX=413, rectY=282, offsetX=140, offsetY=80 |  | [png](5.8-measurement.png) |
| 5.9 | focus-selection | 4 | 4 | activeElementId=input#f1, focusEvents=4, tabPresses=2 |  | [png](5.9-focus-selection.png) |
| 5.10 | strictmode | - | - |  |  | [png](5.10-strictmode.png) |
| 5.11 | concurrent | 11 | 13 | isPending=0, filterMatches=1111, batchedSetStates=3, commitsPerBatch=1 |  | [png](5.11-concurrent.png) |
| 5.12 | css-in-js | 67 | 5 | cssVarHue=215 |  | [png](5.12-css-in-js.png) |
| 5.13 | portals-context | 3 | 2 | themeVersion=1, modalOpen=1 |  | [png](5.13-portals-context.png) |
| 5.14 | animation | 151 | 151 | fps=60 |  | [png](5.14-animation.png) |
| 5.15 | changed-elements | 3 | - | changedElementsSupported=1, lastChangedCount=1, panelAChanges=1, panelBChanges=1 |  | [png](5.15-changed-elements.png) |
| 5.16 | accessibility | 3 | 2 | ariaPressed=1, liveRegionUpdates=1 |  | [png](5.16-accessibility.png) |
| 5.17 | devtools | - | - |  |  | [png](5.17-devtools.png) |
| 5.18 | offscreen-worker | - | - |  |  | [png](5.18-offscreen-worker.png) |
| 6.1 | r3f-baseline | - | - | fps=60, counter=1, textureUpdates=1 |  | [png](6.1-r3f-baseline.png) |
| 6.2 | r3f-interaction | - | - |  |  | [png](6.2-r3f-interaction.png) |
| 6.3 | texture-timing | - | - | textureUploads=241, commits=250, fps=60, frames=30 |  | [png](6.3-texture-timing.png) |
| 6.4 | webgpu | - | - |  |  | [png](6.4-webgpu.png) |
| 6.5 | texture-perf | - | - | uploadMs=0.4, fps=60 |  | [png](6.5-texture-perf.png) |

> Next: transcribe these into `docs/RESULTS.md` (add your manual
> observations for the interactive tests), then roll up into
> `docs/COMPATIBILITY.md`.
