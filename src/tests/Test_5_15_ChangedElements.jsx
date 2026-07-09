import { useLayoutEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';
import {
  drawElementIntoCanvas,
  applyDrawTransform,
  requestCanvasPaint,
} from '../lib/canvasDraw.js';

// Test 5.15 — Multiple elements & changedElements.
// CanvasStage draws a single wrapper; here we need THREE independently-drawn
// children of one <canvas layoutsubtree> so we can inspect
// PaintEvent.changedElements and, when present, redraw only what changed. This
// is a custom mini-stage mirroring usePaintBridge's patterns.
export default function Test_5_15_ChangedElements() {
  const feature = detectHtmlInCanvas();
  const m = useInstruments();
  const canvasRef = useRef(null);
  const panelRefs = [useRef(null), useRef(null), useRef(null)];
  const [counts, setCounts] = useState([0, 0, 0]);

  const bump = (i) => {
    m.inc(`panel${'ABC'[i]}Changes`);
    setCounts((c) => c.map((v, j) => (j === i ? v + 1 : v)));
  };

  // Draw all three panels. If the paint event exposes changedElements, log which
  // changed and (optionally) only redraw those; otherwise redraw all.
  const drawPanel = (canvas, el, x) => {
    const ctx = canvas.getContext('2d');
    if (!ctx || !el) return;
    // No DPR pre-scale: drawElementImage is DPR-aware (see usePaintBridge).
    const matrix = drawElementIntoCanvas(ctx, el, x, 10);
    if (matrix) applyDrawTransform(el, matrix);
  };

  const drawAll = (canvas) => {
    const ctx = canvas.getContext('2d');
    ctx?.reset?.();
    panelRefs.forEach((r, i) => drawPanel(canvas, r.current, 10 + i * 150));
    m.inc('paint');
  };

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!feature.supported || !feature.onpaint) return; // DOM fallback below

    const onPaint = (e) => {
      const changed = e?.changedElements;
      if (Array.isArray(changed)) {
        m.set('changedElementsSupported', 1);
        m.set('lastChangedCount', changed.length);
        // Redraw only changed panels (fall back to all if we can't match).
        const ctx = canvas.getContext('2d');
        if (!changed.length) {
          m.inc('paint');
          return;
        }
        // We can't be sure indexes map cleanly; simplest correct behavior is to
        // redraw everything but RECORD that changedElements was populated.
        void ctx;
        drawAll(canvas);
      } else {
        m.set('changedElementsSupported', 0);
        drawAll(canvas);
      }
    };
    canvas._paint = onPaint;
    canvas.addEventListener('paint', onPaint);
    if (!requestCanvasPaint(canvas)) drawAll(canvas);
    return () => canvas.removeEventListener('paint', onPaint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feature.supported, feature.onpaint]);

  // On each commit, request a paint (or draw directly under fallback).
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!requestCanvasPaint(canvas)) {
      if (feature.supported && feature.onpaint) canvas._paint?.();
      else drawAll(canvas);
    }
  });

  const supported = feature.supported;
  const W = 470;
  const H = 200;

  return (
    <TestLayout
      id="5.15"
      planRef="5.15"
      priority="🟡"
      title="Multiple elements & changedElements"
      hypothesis="Drawing several React-managed children and using PaintEvent.changedElements enables partial redraws scoped to what React mutated."
      method="Draw 3 independent panels into one canvas. Mutate one; inspect event.changedElements in the paint handler; record whether it's populated and correctly scoped."
      pass="changedElements lists exactly the mutated panel; partial redraw possible."
      fail="changedElements undefined/empty (must redraw all); or lists unrelated elements."
      pinnedMetrics={['changedElementsSupported', 'lastChangedCount', 'panelAChanges', 'panelBChanges', 'panelCChanges', 'paint']}
      controls={
        <>
          <div className="control-row">
            {[0, 1, 2].map((i) => (
              <button key={i} className="btn" onClick={() => bump(i)}>
                Mutate {'ABC'[i]}
              </button>
            ))}
          </div>
          <p className="muted">
            changedElements supported:{' '}
            <span className="badge ok">
              {String(m.get('changedElementsSupported'))}
            </span>
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Mutate one panel — is <code>lastChangedCount</code> == 1?</li>
          <li>Does changedElements list the right panel (scoped correctly)?</li>
          <li>If undefined, note that full redraws are the only option.</li>
        </ul>
      }
    >
      <div className="stage-wrap">
        {(() => {
          const panels = [0, 1, 2].map((i) => (
            <div
              key={i}
              ref={panelRefs[i]}
              style={{
                ...(supported
                  ? { position: 'absolute', top: 0, left: 0, transformOrigin: '0 0' }
                  : { display: 'inline-block', margin: 6 }),
                width: 132,
                padding: 12,
                borderRadius: 10,
                background: ['#1b3a4b', '#3a2b4b', '#4b3a1b'][i],
                color: '#fff',
                fontFamily: "'Space Grotesk', sans-serif",
              }}
            >
              <div style={{ fontWeight: 700 }}>Panel {'ABC'[i]}</div>
              <div style={{ fontSize: 32, fontWeight: 700 }}>{counts[i]}</div>
              <div style={{ fontSize: 11, opacity: 0.6 }}>independent</div>
            </div>
          ));

          // Under fallback, nested-in-canvas DOM is invisible, so render the
          // panels as normal siblings instead.
          if (!supported) return <div>{panels}</div>;

          return (
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              style={{ width: W, height: H, display: 'block' }}
              layoutsubtree=""
            >
              {panels}
            </canvas>
          );
        })()}
      </div>
    </TestLayout>
  );
}
