// usePaintBridge.js — The crux of React ↔ HTML-in-Canvas integration.
//
// Responsibilities:
//   1. On every React commit (configurable), ask the browser to repaint.
//   2. Handle the `paint` event: reset ctx, DPR-scale, draw the element(s),
//      apply the returned transform back so events map correctly.
//   3. Instrument paint counts, commit counts, and draw errors.
//   4. Degrade gracefully to plain DOM when the API is absent, so the page is
//      still navigable in stable Chrome.
//
// Options let individual tests violate the "happy path" deliberately:
//   - manualRepaint (default true): call requestPaint on each commit. Set false
//     to test whether the browser auto-repaints on DOM mutation (Test 5.2).
//   - applyTransform (default true): write transform back. Set false to observe
//     hit-test breakage (Test 5.5 / 5.6).
//   - offset {x,y}: draw at a deliberate offset from the layout box (Test 5.6).
//   - drawDeps: array; when it changes we also request a paint (for async
//     settle triggers like img.onload — Test 5.3).
//
// Returns { canvasRef, elementRef, supported, redraw } where redraw() forces a
// paint request on demand.

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { detectHtmlInCanvas } from './featureDetect.js';
import {
  drawElementIntoCanvas,
  applyDrawTransform,
  requestCanvasPaint,
} from './canvasDraw.js';
import { instruments } from './instrument.js';

export function usePaintBridge(options = {}) {
  const {
    manualRepaint = true,
    applyTransform = true,
    offset = { x: 0, y: 0 },
    drawDeps = [],
    onPaint, // optional extra hook(ctx, {matrix, element, canvas})
    // Off by default: drawElementImage is DPR-aware, so pre-scaling the context
    // double-scales on Retina. Opt in only if a build proves otherwise.
    dprScale = false,
  } = options;

  const canvasRef = useRef(null);
  const elementRef = useRef(null);
  const feature = detectHtmlInCanvas();
  const supported = feature.supported;

  // Stash latest option values in refs so the paint handler (bound once) sees
  // fresh values without re-subscribing.
  const opt = useRef({ applyTransform, offset, onPaint, dprScale });
  opt.current = { applyTransform, offset, onPaint, dprScale };

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const element = elementRef.current;
    if (!canvas || !element) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      ctx.reset?.();
      // NOTE: we do NOT pre-scale the context for DPR. drawElementImage is
      // itself DPR-aware — it rasterizes the element at the canvas backing
      // store's device resolution (the blog's reference example calls it with no
      // context scaling). An earlier version applied ctx.setTransform(dpr) here,
      // which DOUBLE-scaled on Retina and clipped ~50% of the content. useDpr
      // still sizes the backing store to device pixels for crispness; the method
      // fills it correctly on its own. `dprScale` is kept as an opt-in escape
      // hatch for builds where the method turns out NOT to be DPR-aware.
      if (opt.current.dprScale && canvas.width) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width) {
          const scale = canvas.width / rect.width;
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
        }
      }
      const { x, y } = opt.current.offset;
      const matrix = drawElementIntoCanvas(ctx, element, x, y);
      if (opt.current.applyTransform && matrix) {
        applyDrawTransform(element, matrix);
      }
      opt.current.onPaint?.(ctx, { matrix, element, canvas });
      instruments.inc('paint');
    } catch (err) {
      instruments.inc('paintError');
      instruments.set('lastError', String(err?.message || err));
      // eslint-disable-next-line no-console
      console.error('[paintBridge] paint failed', err);
    }
  }, []);

  // Bind the paint event once. Under fallback (no onpaint), we drive paint()
  // manually via commits and rAF so the page still shows *something*.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (supported && feature.onpaint) {
      canvas.addEventListener('paint', paint);
      // Kick an initial paint.
      if (!requestCanvasPaint(canvas)) paint();
      return () => canvas.removeEventListener('paint', paint);
    }

    // Fallback path: no paint event. Draw immediately; commits will re-drive.
    paint();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paint, supported]);

  // On every commit: bump commit counter and (optionally) request a repaint.
  useLayoutEffect(() => {
    instruments.inc('commit');
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (manualRepaint) {
      if (!requestCanvasPaint(canvas)) {
        // No requestPaint available (fallback or older build): paint directly.
        paint();
      }
    }
  });

  // React to explicit draw-dependency changes (e.g. async content settled).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!requestCanvasPaint(canvas)) paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, drawDeps);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!requestCanvasPaint(canvas)) paint();
  }, [paint]);

  return { canvasRef, elementRef, supported, redraw };
}
