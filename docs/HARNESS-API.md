# Harness API — contract for test pages

This is the **locked contract** every test page builds against. Read this plus the
two exemplars (`src/tests/Test_5_1_StaticFidelity.jsx`,
`src/tests/Test_5_2_RepaintPropagation.jsx`) before writing a page.

## Page contract

- One file per test: `src/tests/Test_<id>_<Name>.jsx`.
- **Default export** a component named like the file.
- The page is **already registered** in `src/registry.js` — do NOT edit the registry.
- Compose the page from `TestLayout` (shell) + `CanvasStage` (the drawn canvas)
  + `useInstruments` (metrics). Match the exemplars' structure and tone.

## What you may and may not touch

- ✅ Create/replace **your own** `src/tests/Test_*.jsx` file(s).
- ❌ Do **not** edit shared files: `src/lib/*`, `src/components/*`,
  `src/registry.js`, `src/App.jsx`, `src/main.jsx`, `src/styles.css`,
  `index.html`, `package.json`.
- ❌ Do **not** run `npm install` or `npm run build` (a single integration build
  runs at the end; concurrent builds collide on `dist/`).
- Styling: use **inline styles** (see exemplars) or the existing shared classes
  (`.field`, `.btn`, `.btn-primary`, `.control-row`, `.check`, `.badge`,
  `.notes-list`, `.stage-label`, `.muted`). Do not add new CSS files.

## `TestLayout` — the page shell

```jsx
import { TestLayout } from '../components/TestLayout.jsx';

<TestLayout
  id="5.4" planRef="5.4" priority="🔴"       // priority: 🔴 | 🟠 | 🟡
  title="…"
  hypothesis="…"                              // one line from the plan
  method="…" pass="…" fail="…"                // footer crib from the plan
  controls={<>…buttons/toggles…</>}           // right panel
  notes={<ul className="notes-list">…</ul>}   // "observe / record" panel
  pinnedMetrics={['paint', 'commit', '…']}    // instrument keys shown first
>
  {/* stage area — usually a <CanvasStage> */}
</TestLayout>
```

## `CanvasStage` — the drawn 2D canvas

```jsx
import { CanvasStage } from '../components/CanvasStage.jsx';

<CanvasStage
  ref={stageRef}            // {redraw(), canvas, element, dpr, cssSize}
  width={480} height={320}  // CSS px
  bridgeOptions={{ /* see below */ }}
  childStyle={{ /* style for the drawn wrapper — NEVER set transform here */ }}
>
  {/* the React subtree that gets drawn into the canvas */}
</CanvasStage>
```

`CanvasStage` draws a **single wrapper `<div>`** (its direct child) into the
canvas each paint, then writes the returned `DOMMatrix` back to that wrapper's
`style.transform` so events hit-map. Under fallback (no API) the subtree renders
as normal DOM so the page stays usable in stable Chrome.

### `bridgeOptions` (forwarded to `usePaintBridge`)

- `manualRepaint` (default `true`) — call `requestPaint()` on every React
  commit. Set `false` to test whether the browser auto-repaints on DOM mutation.
- `applyTransform` (default `true`) — write the returned transform back. Set
  `false` to deliberately break hit-testing (Test 5.5 / 5.6).
- `offset` `{x,y}` (default `{0,0}`) — draw at an offset from the layout box
  (Test 5.6).
- `drawDeps` (array) — request a paint when any value changes (async settle,
  e.g. `[imgLoaded, fontReady]`).
- `onPaint(ctx, {matrix, element, canvas})` — extra hook run inside each paint
  (record latency, inspect `changedElements` via the event, custom draws).
- `dprScale` (default `true`) — scale the 2D context so 1 unit = 1 CSS px.

## Metrics — `useInstruments()`

```jsx
import { useInstruments } from '../lib/instrument.js';
const m = useInstruments();
m.inc('paint');            // counter++
m.set('dpr', 2);           // set a value
m.mark('click');           // timestamp
m.measure('click','lat');  // ms since mark -> metric 'lat'
```

`paint`, `commit`, `paintError`, `lastError` are auto-recorded by the bridge.
Anything you `set`/`inc` shows in the Live-metrics panel automatically.

## Advanced / lower-level

For tests that need **multiple** drawn elements or custom draw logic
(e.g. 5.15 `changedElements`, 6.x 3D), you may bypass `CanvasStage` and use the
primitives directly:

```jsx
import { usePaintBridge } from '../lib/usePaintBridge.js';
import {
  drawElementIntoCanvas, applyDrawTransform, captureElement,
  requestCanvasPaint, getElementTransform,
} from '../lib/canvasDraw.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';
```

`detectHtmlInCanvas()` returns `{ supported, draw, capture, requestPaint,
onpaint, layoutsubtree, getElementTransform, webgl, webgpu }` — always
feature-gate and provide a DOM fallback so the page renders in stable Chrome.

## Graceful degradation (required)

Every page must render *something* useful when `detectHtmlInCanvas().supported`
is `false`. `CanvasStage` handles this for the common case. If you go
lower-level, branch on `supported` and fall back to plain DOM. Never leave a
blank page in stable Chrome.

> ⚠️ **Gotcha:** DOM nested *inside* a `<canvas>` element is **fallback content**
> that browsers only render when they can't support `<canvas>` at all. Under the
> HTML-in-Canvas API the browser lays it out (that's what `layoutsubtree`
> enables) and you draw it — but in a browser **without** the flag, `<canvas>`
> IS supported, so nested DOM is **invisible**. So when the API is absent, render
> your subtree as a **sibling** of (or instead of) the canvas, not inside it.
> `CanvasStage` already does this; replicate it if you hand-roll a canvas.
