# What's needed to run proper tests

This harness is **built and smoke-verified** (build passes; all 23 pages render
under jsdom without crashing). But "proper tests" — actually exercising the
HTML-in-Canvas API and recording the plan's findings — need things this
environment didn't have. This file lists them, most-blocking first.

> **What I could verify here:** `npm run build` (green) and `npm run smoke` (23/23
> pages render, DOM-fallback path). **What I could not:** anything touching the
> real API, because (a) no Chrome Canary with the flag was available and (b)
> headless Chrome is blocked in this sandbox (Mach port permission denied). So
> every result cell in `docs/RESULTS.md` is still empty.

---

## 1. Required — without these there is no real test

### 1.1 A browser that actually exposes the API 🔴
The whole point. One of:

- **Chrome Canary ≥ 149** with `chrome://flags/#canvas-draw-element` → **Enabled**
  → relaunch. (Recommended, matches the blog's instructions.)
- **Chrome 148–150** on a page carrying a valid **Origin Trial token** (see 1.3).

**Confirm it worked:** open the harness; the top banner must turn **green** and
show `draw=drawElementImage` (or whatever name resolved). If it's amber/red, the
API isn't active and you're only seeing the DOM fallback.

> Note: Chrome **150 stable** exists on this machine, but stable Chrome without
> the flag or an OT token will *not* expose `drawElementImage`. Use Canary + flag.

### 1.2 A stable Chrome side-by-side (control) 🔴
Same URL, ordinary Chrome, no flag. This is the DOM-only baseline for the
fidelity diff (5.1) and "does it also break without canvas?" comparisons.

### 1.3 (If testing a real origin) an Origin Trial token 🟠
To test on a deployed origin or in regular Chrome for other users, register the
origin at the Chrome Origin Trials dashboard and paste the token into the
`<meta http-equiv="origin-trial" ...>` slot already stubbed in `index.html`.
Not needed for localhost + Canary + flag.

### 1.4 The dev server running 🔴
```bash
npm install     # already done here
npm run dev     # http://localhost:5173
```

---

## 2. Required for the 3D track specifically

### 2.1 A real GPU / non-headless rendering path 🔴 (for §6)
The R3F scenes need working WebGL. SwiftShader/software rendering will run but
perf numbers (6.5) will be meaningless. Use a machine with a real GPU.

### 2.2 WebGPU-enabled Chrome 🟠 (for 6.4)
`navigator.gpu` must exist. Recent Chrome has it on by default on macOS/Windows;
on Linux you may need `--enable-unsafe-webgpu`. Test 6.4 additionally needs
`GPUQueue.copyElementImageToTexture`, which only appears with the origin trial.

### 2.3 A Three.js build that ships `THREE.HTMLTexture` ⚠️ blocker for the *real* 6.1
**`THREE.HTMLTexture` does not exist in `three@0.175`** (verified — only an
unrelated `examples/jsm/interactive/HTMLMesh` SVG helper). The 3D pages currently
run a **CanvasTexture fallback** that demonstrates the DOM→texture→mesh data flow.
To test the *actual* proposed integration you need one of:
- a newer/experimental Three.js that ships `HTMLTexture`, **or**
- a hand-wired path calling the raw WebGL `gl.texElementImage2D(...)` (the
  harness detects the method name in `featureDetect.js`; the wiring would be new
  code in the 6.x pages).

---

## 3. Required for the manual tests (a human at the keyboard)

Many tests are inherently interactive — no way around a person doing this:

| Action | Tests |
|---|---|
| Type / paste / select-all in fields | 5.4, 5.9 |
| IME / dead-key composition | 5.4 |
| **Cmd/Ctrl+F find-in-page** over drawn text | 5.4, 5.9 |
| Native right-click context menu | 5.4 |
| Mouse hover / click grid / drag-select | 5.6, 5.9 |
| Tab / Shift+Tab focus traversal | 5.9 |
| Visual "does it jump/flicker?" judgement | 5.5 |
| Rotate/click the 3D mesh | 6.1, 6.2 |

---

## 4. Required tooling for specific tests

- **React DevTools** browser extension — 5.17 (find components, edit props/hooks).
- **Chrome DevTools → Accessibility pane** — 5.16, 5.17 (inspect the a11y tree of
  drawn nodes).
- **A screen reader** — 5.16 (announcements): VoiceOver (macOS, `Cmd+F5`, built
  in) or NVDA (Windows, free).
- **DevTools → Performance / FPS meter** — 5.14, 6.5 (cross-check the in-page fps
  metric; watch main-thread cost).

---

## 5. Recommended — for repeatable, automated runs & evidence

Not strictly required (you can drive everything by hand), but needed if you want
CI-grade, non-flaky results and screenshot diffs.

### 5.1 A browser-automation driver 🟠
**Playwright** is the best fit. Install and point it at real Canary (its bundled
Chromium won't have the origin-trial feature):
```bash
npm i -D @playwright/test
```
```js
// launch real Canary with the flag; then assert the harness banner is green
const browser = await chromium.launch({
  channel: 'chrome-canary',
  args: ['--enable-features=CanvasDrawElement'], // ⚠️ verify exact switch (see §7)
});
```
> **Caveat:** the exact command-line switch that mirrors
> `chrome://flags/#canvas-draw-element` needs confirming (see §7). The reliable
> gate in any script is: load the page and assert the status banner shows the API
> detected before running assertions.

### 5.2 Screenshot-diff libraries 🟡 (for 5.1 fidelity)
```bash
npm i -D pixelmatch pngjs
```
Capture the canvas render and the DOM control, diff, and assert the delta is
under a DPR-aware threshold. (Playwright's `toHaveScreenshot` also works.)

### 5.3 Capture space for evidence 🟡
Screenshots and screen recordings (caret latency in 5.4, jump/flicker in 5.5) go
in `captures/` (already created and gitignored). macOS: `Cmd+Shift+5`.

### 5.4 An environment where Chrome can spawn child processes 🔴 for any automation
This sandbox blocked headless Chrome entirely (`bootstrap_check_in ... Permission
denied (1100)` — the multi-process Mach handshake). Automated runs need a normal
desktop session (or a CI image with proper Chrome sandboxing), not this harness.

---

## 6. Per-test requirement matrix

Legend: **API** = needs the origin-trial API active · **Man** = needs manual
interaction · **Tool** = needs extra tooling · **GPU** = needs real GPU.

| Test | API | Man | Tool | GPU | Notes |
|------|:---:|:---:|:----:|:---:|-------|
| 5.1 Static fidelity | ✓ | | screenshot diff | | compare vs stable-Chrome control |
| 5.2 Repaint propagation | ✓ | ✓ | | | toggle bridge on/off |
| 5.3 Async settling | ✓ | ✓ | | | watch image appear w/o redraw |
| 5.4 Controlled forms | ✓ | ✓ | screen rec | | typing, IME, find-in-page |
| 5.5 Transform vs style | ✓ | ✓ | | | visual jump/flicker call |
| 5.6 Hit-testing | ✓ | ✓ | | | click grid at offset |
| 5.7 Event delegation | ✓ | ✓ | | | portal/doc click counts |
| 5.8 Measurement | ✓ | ✓ | | | popover vs visual position |
| 5.9 Focus/selection | ✓ | ✓ | | | tab order, find-in-page |
| 5.10 StrictMode | ✓ | | | | `?strict=0/1`, console warnings |
| 5.11 Concurrent | ✓ | ✓ | | | tearing under transition |
| 5.12 CSS-in-JS | ✓ | ✓ | | | @keyframes freeze check |
| 5.13 Portals/context | ✓ | ✓ | | | modal portal location |
| 5.14 Animation | ✓ | | DevTools FPS | ✓ | fps in-canvas vs DOM |
| 5.15 changedElements | ✓ | ✓ | | | inspect `PaintEvent.changedElements` |
| 5.16 Accessibility | ✓ | ✓ | a11y pane + screen reader | | manual inspection |
| 5.17 DevTools | ✓ | ✓ | React DevTools | | manual inspection |
| 5.18 Offscreen capture | ✓ | ✓ | | | `captureElementImage` presence |
| 6.1 R3F baseline | ✓ | ✓ | | ✓ | **needs THREE.HTMLTexture (see 2.3)** |
| 6.2 3D interaction | ✓ | ✓ | | ✓ | expected largely unsolved |
| 6.3 Texture timing | ✓ | ✓ | | ✓ | strategy tearing compare |
| 6.4 WebGPU | ✓ | | | ✓ | needs WebGPU + `copyElementImageToTexture` |
| 6.5 Texture perf | ✓ | | DevTools perf | ✓ | real GPU for meaningful numbers |

---

## 7. Open questions to confirm before automating

1. **Exact CLI switch** for `chrome://flags/#canvas-draw-element` (for headless
   automation). Until confirmed, gate scripts on the harness banner instead of
   assuming the flag took.
2. **Resolved API symbol names** in your Canary build — the blog/repo disagree
   (`drawElementImage` vs `drawElement`/`placeElement`). `featureDetect.js`
   handles all three; just note which the banner shows and record it in
   `RESULTS.md`.
3. Whether **`captureElementImage`** and **`getElementTransform`** are present in
   your build (5.18, 6.2) — both are feature-detected and shown in the banner.

---

## 8. Fastest path to real results (checklist)

- [ ] Install Chrome Canary ≥ 149.
- [ ] `chrome://flags/#canvas-draw-element` → Enabled → relaunch.
- [ ] `npm run dev`, open the URL in Canary, confirm the banner is **green**.
- [ ] Open the same URL in stable Chrome as the control.
- [ ] Work through tests top-to-bottom; for each, use the on-page Controls +
      Live-metrics and fill the matching block in `docs/RESULTS.md`.
- [ ] Drop screenshots/recordings in `captures/`.
- [ ] Roll findings up into `docs/COMPATIBILITY.md` and write the verdict.
- [ ] (Optional) add Playwright + pixelmatch (§5) for repeatable runs and 5.1
      screenshot diffs.
