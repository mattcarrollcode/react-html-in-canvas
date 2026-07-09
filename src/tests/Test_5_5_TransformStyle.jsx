import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';
import {
  drawElementIntoCanvas,
  applyDrawTransform,
  requestCanvasPaint,
} from '../lib/canvasDraw.js';

// Test 5.5 — Transform write-back vs React style ownership.
// drawElementImage returns a DOMMatrix we must assign to element.style.transform
// so events map. But if React ALSO writes that element's transform (or diffs its
// style prop), the two fight. We build three variants with a small custom stage
// so React can own the style of the SAME element the bridge draws:
//   1. Safe — React never sets transform on the drawn element.
//   2. Conflict — React sets style.transform each render → fights the write-back.
//   3. Style-no-transform — React changes an unrelated style key each render →
//      does React's style diff clobber the externally-set transform?
// A shared ticker forces frequent re-commits so any fight is visible.
export default function Test_5_5_TransformStyle() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, [running]);

  return (
    <TestLayout
      id="5.5"
      planRef="5.5"
      priority="🔴"
      title="Transform write-back vs React style"
      hypothesis="Writing element.style.transform from onpaint conflicts with React re-renders unless the drawn element is one React never styles."
      method="Three variants side by side, each re-committing on a 200ms ticker: (1) safe wrapper, (2) React also sets style.transform, (3) React sets a non-transform style key each render. Watch for jump/flicker."
      pass="Variant 1 stable; the page documents which variants break and why."
      fail="Variant 2/3 flicker or jump to origin as React's commit overwrites the write-back before the next paint."
      pinnedMetrics={['paint_safe', 'paint_conflict', 'paint_style', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={() => setRunning((r) => !r)}>
              {running ? 'Pause ticker' : 'Resume ticker'}
            </button>
            <button className="btn" onClick={() => setTick((t) => t + 1)}>
              Step once
            </button>
          </div>
          <p className="muted">
            tick = {tick}. Each tick forces a React commit on all three variants.
            Watch whether the drawn box holds position (safe) or jumps/flickers
            (conflict).
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Variant 1 (safe): should stay put — this is the recommended pattern.</li>
          <li>Variant 2 (conflict): expected to jump/flicker every tick.</li>
          <li>
            Variant 3 (style, no transform): does React's style diff wipe the
            bridge's transform? Watch closely.
          </li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <MiniStage
          label="1 · Safe (React never sets transform)"
          metricKey="paint_safe"
          variant="safe"
          tick={tick}
        />
        <MiniStage
          label="2 · Conflict (React sets transform)"
          metricKey="paint_conflict"
          variant="conflict"
          tick={tick}
        />
        <MiniStage
          label="3 · Style, no transform key"
          metricKey="paint_style"
          variant="style"
          tick={tick}
        />
      </div>
    </TestLayout>
  );
}

// A minimal drawn canvas that draws a single element and (by variant) lets React
// contend for that element's style. Mirrors usePaintBridge but kept inline so we
// can put React-controlled style on the exact drawn element.
function MiniStage({ label, metricKey, variant, tick }) {
  const feature = detectHtmlInCanvas();
  const canvasRef = useRef(null);
  const elRef = useRef(null);
  const m = useInstruments();
  const W = 260;
  const H = 200;

  // Bind paint once.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!feature.supported || !feature.onpaint) {
      // Fallback: nothing to draw into; the element renders as normal DOM below.
      return;
    }
    const ctx = canvas.getContext('2d');
    const onPaint = () => {
      const el = elRef.current;
      if (!ctx || !el) return;
      ctx.reset?.();
      // No DPR pre-scale: drawElementImage is DPR-aware (see usePaintBridge).
      const matrix = drawElementIntoCanvas(ctx, el, 20, 20);
      // In the "safe" variant we own transform exclusively. In "conflict"/"style"
      // React will re-assert style on commit; we still write the bridge transform
      // here to reproduce the race.
      if (matrix) applyDrawTransform(el, matrix);
      m.inc(metricKey);
    };
    canvas._paint = onPaint;
    canvas.addEventListener('paint', onPaint);
    if (!requestCanvasPaint(canvas)) onPaint();
    return () => canvas.removeEventListener('paint', onPaint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feature.supported, feature.onpaint, metricKey]);

  // On every commit (tick), request a repaint — and let React re-apply style to
  // the drawn element for the conflict variants.
  useLayoutEffect(() => {
    m.inc('commit');
    const canvas = canvasRef.current;
    if (canvas && !requestCanvasPaint(canvas)) canvas._paint?.();
  });

  const supported = feature.supported;

  // React-controlled style on the DRAWN element — this is the crux. For the
  // conflict variant React sets transform (fighting the bridge). For the style
  // variant React sets background (a non-transform key) which may still trigger
  // a style recalculation that drops the imperatively-set transform.
  const reactStyle =
    variant === 'conflict'
      ? { transform: `translateX(${(tick % 5) * 4}px)` }
      : variant === 'style'
        ? { background: tick % 2 ? '#0d1b2a' : '#12263a' }
        : null;

  const drawnBox = (
    <div
      ref={elRef}
      style={{
        ...(supported
          ? { position: 'absolute', top: 0, left: 0, transformOrigin: '0 0' }
          : null),
        width: 220,
        boxSizing: 'border-box',
        padding: 14,
        borderRadius: 10,
        background: '#0d1b2a',
        color: '#fff',
        fontFamily: "'Space Grotesk', sans-serif",
        // React-owned style for the drawn element (variant-dependent).
        ...reactStyle,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Drawn box</div>
      <div style={{ fontSize: 13, opacity: 0.8 }}>tick {tick}</div>
      <div style={{ fontSize: 11, opacity: 0.6, marginTop: 8 }}>
        {variant === 'safe'
          ? 'React sets no transform here'
          : variant === 'conflict'
            ? 'React sets transform each render'
            : 'React toggles background each render'}
      </div>
    </div>
  );

  return (
    <div>
      <div className="stage-label">{label}</div>
      <div className="stage-wrap" style={{ padding: 12 }}>
        {/* Under fallback, nested-in-canvas DOM is invisible — render the box as
            a normal sibling so the variant is still demonstrable. */}
        {!supported ? (
          <div style={{ width: W, minHeight: H, position: 'relative' }}>
            {drawnBox}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            style={{ width: W, height: H, display: 'block' }}
            layoutsubtree=""
          >
            {drawnBox}
          </canvas>
        )}
      </div>
    </div>
  );
}
