# Recommended React ↔ HTML-in-Canvas integration pattern

This is the pattern the harness implements and validates. It is written as
guidance for anyone integrating React with the HTML-in-Canvas origin trial. Every
rule below was **confirmed against Chrome Canary 152** (see `docs/RESULTS.md` /
`docs/CONFORMANCE.md`).

## The problem in one sentence

The API is an **imperative pull loop** (`onpaint → drawElementImage → write
transform`), but React is a **declarative push system** that owns the DOM, its
`style`, its update scheduling, and event delegation — so a naive integration
either never repaints or fights itself over `style.transform`.

## The four rules

### 1. Bridge every commit to a repaint

The browser does **not** reliably repaint the canvas just because React mutated
the DOM _(confirmed — Test 5.2)_. Drive it explicitly:

```js
// runs after every React commit (no dependency array)
useLayoutEffect(() => {
  canvasRef.current?.requestPaint?.();
});
```

Then do the actual drawing inside the `paint` event, not in the effect — the
effect only *requests* a paint, the browser decides when to fire it:

```js
useLayoutEffect(() => {
  const canvas = canvasRef.current;
  const onPaint = () => {
    const ctx = canvas.getContext('2d');
    ctx.reset();
    const m = ctx.drawElementImage(elementRef.current, 0, 0);
    applyTransform(elementRef.current, m); // rule 2
  };
  canvas.addEventListener('paint', onPaint);
  return () => canvas.removeEventListener('paint', onPaint);
}, []);
```

See `src/lib/usePaintBridge.js` for the production version (with instrumentation,
DPR scaling, and graceful fallback).

### 2. Draw an element React never styles

`drawElementImage` returns a `DOMMatrix` you must write back to
`element.style.transform` so the browser maps events/hit-testing to the drawn
location. **If React also controls that element's `transform`, the next commit
clobbers your write-back** and the content jumps/flickers _(confirmed — Test 5.5)_.

Fix: put a **wrapper element that React never sets `transform` on** as the draw
target, and let React own the *inside*:

```jsx
// bridge writes transform on THIS wrapper; React never sets transform here
<div ref={elementRef}>
  <YourReactApp />   {/* React freely re-renders in here */}
</div>
```

This is exactly what `CanvasStage` does.

### 3. Nudge on async settles that don't cause a commit

Some updates change pixels without a React commit: an `<img>` finishing load, a
web font swapping in, media metadata resolving. Those won't trip the
commit→repaint bridge, so the canvas goes stale _(confirmed — Test 5.3)_. Hook
the settle event to a repaint:

```jsx
<img src={src} onLoad={() => canvasRef.current?.requestPaint?.()} />
document.fonts.ready.then(() => canvasRef.current?.requestPaint?.());
```

### 4. Measurement is draw-space — because you wrote the transform back

Originally predicted to be a blocker; **the Canary 152 run refuted it** (Test 5.8,
conformance C5). Because rule 2 writes the returned transform to
`element.style.transform`, `getBoundingClientRect()` — which accounts for CSS
transforms — reports the element at its **drawn** position, not its layout box.
Measured a panel drawn at offset (140,80): rect came back (413,282), matching the
on-screen location, and a popover placed via the rect landed on the button.

So popovers, tooltips, virtualized lists, and drag libraries that position via
`getBoundingClientRect` **work** — provided you apply the write-back (rule 2). The
one caveat: `IntersectionObserver` visibility across the canvas boundary is still
worth a manual check for your specific case.

> Note the asymmetry with pixel readback: `getBoundingClientRect` sees the drawn
> position, but `getImageData` does **not** see the drawn pixels (the element
> composites as a layer, not into the 2D bitmap). Verify geometry with rects;
> verify pixels with `toDataURL`/screenshots, never `getImageData`.

## Putting it together (the harness API)

```jsx
import { CanvasStage } from './components/CanvasStage.jsx';

function MyPanel() {
  return (
    <CanvasStage width={480} height={320}>
      {/* React owns everything in here; the bridge handles paint + transform */}
      <MyControlledForm />
    </CanvasStage>
  );
}
```

`CanvasStage` composes:

- `useDpr` — sizes the backing store to `devicePixelContentBoxSize` (anti-blur).
- `usePaintBridge` — rules 1–3 above, with options to deliberately break them for
  testing (`manualRepaint`, `applyTransform`, `offset`, `drawDeps`).
- feature detection — falls back to plain DOM when the API is absent, so the same
  code renders in stable Chrome.

## 3D (react-three-fiber) notes

- **`THREE.HTMLTexture` is not in three@0.175** — the experimental class isn't
  shipped, so today you fall back to painting into a `CanvasTexture` and driving
  `texture.needsUpdate` from a commit effect (rule 1 applies) _(Test 6.1)_. When a
  future Three.js ships `HTMLTexture`, pass the DOM element as `material.map`.
- **Interaction round-trip is the hard part** — mapping a raycast hit on the mesh
  back to the underlying DOM handler via `getElementTransform` is largely
  unsolved _(see Test 6.2)_. For interactive 3D UI today, expect to keep the
  interactive DOM in layout space and use the texture for display only.
- Pick one update driver (useFrame vs commit vs paint) to avoid tearing _(see
  Test 6.3)_.

## What NOT to rely on (as of the origin trial)

- Independent CSS animation / scroll inside drawn content — paint is JS-driven.
- Cross-origin iframe content — unsupported by design.
- Stable symbol names — `drawElementImage` may be renamed; always feature-detect
  (see `src/lib/featureDetect.js`).

## TL;DR checklist

- [ ] Repaint on every commit (`requestPaint` in a no-deps `useLayoutEffect`).
- [ ] Draw a wrapper React never transforms; let React own the inside.
- [ ] Repaint on `img.onload`, `document.fonts.ready`, and other async settles.
- [ ] Keep draw offset at origin, or inverse-transform measured coordinates.
- [ ] Feature-detect the API; provide a DOM fallback.
- [ ] Size the canvas to the device pixel grid to avoid blur.
