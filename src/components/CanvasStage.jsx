import { forwardRef, useImperativeHandle } from 'react';
import { useDpr } from '../lib/useDpr.js';
import { usePaintBridge } from '../lib/usePaintBridge.js';
import { mergeRefs } from '../lib/mergeRefs.js';

// CanvasStage — the reusable 2D stage that every 2D test page renders into.
//
// It renders a <canvas layoutsubtree> whose child is the React subtree you pass
// as `children`. Under HTML-in-Canvas, that subtree is drawn into the canvas
// and hit-mapped via the transform write-back. Under fallback (no API), the
// same subtree just renders as normal DOM inside the canvas box, so pages stay
// usable and comparable in stable Chrome.
//
// Props:
//   width, height   CSS size of the canvas (px). Default 480×320 (matches plan).
//   bridgeOptions   forwarded to usePaintBridge (manualRepaint, applyTransform,
//                   offset, drawDeps, onPaint, dprScale).
//   childStyle      style applied to the drawn wrapper element.
//   children        the React subtree to draw.
//
// Exposes { redraw, canvas, element } via ref for pages that need manual control.
//
// IMPORTANT (Test 5.5): the drawn wrapper's style.transform is owned by the
// paint bridge. Do NOT set transform on this wrapper from app code; render an
// inner element instead. The wrapper is intentionally a plain <div> React does
// not restyle per-commit beyond what you pass in childStyle (which should omit
// transform).

export const CanvasStage = forwardRef(function CanvasStage(
  {
    width = 480,
    height = 320,
    bridgeOptions,
    childStyle,
    className,
    children,
  },
  ref,
) {
  const { ref: dprRef, dpr, cssSize } = useDpr();
  const { canvasRef, elementRef, supported, redraw } = usePaintBridge(
    bridgeOptions,
  );

  useImperativeHandle(
    ref,
    () => ({
      redraw,
      get canvas() {
        return canvasRef.current;
      },
      get element() {
        return elementRef.current;
      },
      dpr,
      cssSize,
    }),
    [redraw, canvasRef, elementRef, dpr, cssSize],
  );

  // layoutsubtree must be a real attribute; React passes unknown attributes
  // through on DOM elements, but we set it explicitly to be safe across builds.
  const canvasProps = {
    width,
    height,
    className,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      display: 'block',
    },
    ref: mergeRefs(dprRef, canvasRef),
  };
  // Set `layoutsubtree` whenever the draw API is present — it's the REQUIRED
  // opt-in for drawElementImage, and Canary 152 does NOT reflect it as an IDL
  // property (so feature.layoutsubtree is an unreliable false). Gate on
  // `supported` (draw method present) instead. Harmless in browsers without it.
  if (supported) canvasProps.layoutsubtree = '';

  // IMPORTANT: DOM nested inside <canvas> is *fallback content* that browsers
  // only render when they can't support <canvas> at all. Under HTML-in-Canvas
  // the browser DOES lay it out (that's what `layoutsubtree` enables) and we
  // draw it. But in a browser without the flag, canvas IS supported, so that
  // nested DOM would be invisible. To keep pages usable as a control in stable
  // Chrome, when the API is absent we render the subtree as a normal SIBLING
  // (not inside the canvas) at the same box size.
  const child = (
    <div
      ref={elementRef}
      className="stage-child"
      style={{
        ...(supported
          ? { position: 'absolute', top: 0, left: 0, transformOrigin: '0 0' }
          : null),
        width: `${width}px`,
        boxSizing: 'border-box',
        ...childStyle,
      }}
    >
      {children}
    </div>
  );

  if (!supported) {
    // DOM fallback: subtree rendered normally, no canvas drawing.
    return (
      <div className="stage-wrap" data-supported={false}>
        <div
          style={{
            width: `${width}px`,
            minHeight: `${height}px`,
            position: 'relative',
          }}
        >
          {child}
        </div>
      </div>
    );
  }

  return (
    <div className="stage-wrap" data-supported={supported}>
      <canvas {...canvasProps}>
        {/*
          The drawn wrapper. Its transform is managed by the paint bridge; the
          browser lays this out because of `layoutsubtree`.
        */}
        {child}
      </canvas>
    </div>
  );
});
