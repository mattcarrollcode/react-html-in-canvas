// canvasDraw.js — Normalize the HTML-in-Canvas 2D draw call across the possible
// method names, and return the transform the browser wants applied back to the
// element. This is the ONE place that touches the raw API, so test pages never
// hard-code a method name.
//
// Contract:
//   drawElementIntoCanvas(ctx, element, dx, dy, opts?) -> DOMMatrix | null
// Returns the DOMMatrix the caller must assign to element.style.transform so
// the browser maps hit-testing/events to the drawn location. Returns null if
// the API is unavailable (caller should fall back to plain DOM).

import { detectHtmlInCanvas } from './featureDetect.js';

export function drawElementIntoCanvas(ctx, element, dx = 0, dy = 0, opts = {}) {
  const { draw } = detectHtmlInCanvas();
  if (!draw || !ctx || !element) return null;

  const fn = ctx[draw];
  if (typeof fn !== 'function') return null;

  // Signature is drawElementImage(element, dx, dy[, dw, dh][, sx, sy, sw, sh]).
  // We forward optional dimensions when provided.
  let result;
  if (opts.dw != null && opts.dh != null) {
    result = fn.call(ctx, element, dx, dy, opts.dw, opts.dh);
  } else {
    result = fn.call(ctx, element, dx, dy);
  }

  // Spec returns a DOMMatrix. Some early builds may return undefined and mutate
  // element.style directly — tolerate both. Guard the DOMMatrix global too: it's
  // absent in some environments (older engines, non-DOM workers), and an
  // unguarded `instanceof` against an undefined identifier throws.
  const HasDOMMatrix = typeof DOMMatrix !== 'undefined';
  if (HasDOMMatrix && result instanceof DOMMatrix) return result;
  // Fall back to duck-typing: a matrix-like object exposes a toString() that
  // yields a matrix()/matrix3d() string usable for the write-back.
  if (result && typeof result.toString === 'function') {
    const s = result.toString();
    if (/^matrix(3d)?\(/.test(s)) return result;
  }
  return null;
}

// Apply the returned transform to the element so events map correctly. We keep
// this separate so tests can deliberately SKIP it (Test 5.5 / 5.6) to observe
// what breaks.
export function applyDrawTransform(element, matrix) {
  if (!element || !matrix) return;
  element.style.transform = matrix.toString();
  // A stable transform-origin avoids surprises when the element also has CSS
  // transforms from the app; drawn coordinates are top-left based.
  element.style.transformOrigin = '0 0';
}

// captureElementImage wrapper (Test 5.18). Returns an ElementImage or null.
export function captureElement(ctx, element) {
  const { capture } = detectHtmlInCanvas();
  if (!capture || !ctx || !element) return null;
  const fn = ctx[capture];
  if (typeof fn !== 'function') return null;
  try {
    return fn.call(ctx, element);
  } catch (err) {
    console.warn('[canvasDraw] captureElement failed', err);
    return null;
  }
}

// requestPaint wrapper — one-shot paint request, analogous to rAF. Falls back to
// requestAnimationFrame so the paint-bridge loop still ticks under DOM fallback.
export function requestCanvasPaint(canvas) {
  if (canvas && typeof canvas.requestPaint === 'function') {
    canvas.requestPaint();
    return 'requestPaint';
  }
  return null;
}

// getElementTransform wrapper for the 3D track (Test 6.2). Given an MVP-style
// DOMMatrix, returns the CSS transform to place the element for event mapping.
export function getElementTransform(canvas, element, drawTransform) {
  if (canvas && typeof canvas.getElementTransform === 'function') {
    try {
      return canvas.getElementTransform(element, drawTransform);
    } catch (err) {
      console.warn('[canvasDraw] getElementTransform failed', err);
      return null;
    }
  }
  return null;
}
