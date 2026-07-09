import { useRef, useState, useEffect } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.2 — Re-render → repaint propagation.
// The key question of the whole harness: when React state changes and mutates
// the DOM, does the canvas update? We compare WITH the manual paint bridge
// (requestPaint on every commit) vs WITHOUT it (rely on the browser auto-firing
// `paint` on DOM mutation — the plan predicts this is NOT automatic).
export default function Test_5_2_RepaintPropagation() {
  const stageRef = useRef(null);
  const m = useInstruments();
  const [count, setCount] = useState(0);
  const [manualRepaint, setManualRepaint] = useState(true);
  const [burst, setBurst] = useState(false);

  // Record click→pixel latency: mark on click, measure after the commit that
  // the paint bridge triggers. We approximate "pixel shown" as the paint after
  // the commit; a precise measure would read back canvas pixels.
  const clickTs = useRef(0);

  // Burst mode: fire many rapid setStates to observe batching vs missed paints.
  useEffect(() => {
    if (!burst) return;
    let n = 0;
    const id = setInterval(() => {
      setCount((c) => c + 1);
      n++;
      if (n >= 60) {
        setBurst(false);
      }
    }, 16);
    return () => clearInterval(id);
  }, [burst]);

  const bump = () => {
    clickTs.current = performance.now();
    m.mark('click');
    setCount((c) => c + 1);
  };

  return (
    <TestLayout
      id="5.2"
      planRef="5.2"
      priority="🔴"
      title="Re-render → repaint propagation"
      hypothesis="A React state change that mutates the DOM causes the canvas to update — but likely only via an explicit commit→requestPaint bridge."
      method="Increment a counter shown in the drawn subtree, WITH the manual bridge and WITHOUT it. Compare paint-event count vs React commit count; measure click→paint latency; burst-update to probe batching."
      pass="Canvas reflects the new value on every click, in both modes."
      fail="Stale canvas when manual bridge is OFF (⇒ requestPaint is required); double-paint/flicker; missed paints under burst."
      pinnedMetrics={['count', 'commit', 'paint', 'click_to_paint_ms']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={bump}>
              Increment ({count})
            </button>
            <button className="btn" onClick={() => setCount(0)}>
              Reset count
            </button>
          </div>
          <div className="control-row">
            <label className="check">
              <input
                type="checkbox"
                checked={manualRepaint}
                onChange={(e) => setManualRepaint(e.target.checked)}
              />
              Manual paint bridge (requestPaint on commit)
            </label>
          </div>
          <div className="control-row">
            <button
              className="btn"
              disabled={burst}
              onClick={() => setBurst(true)}
            >
              {burst ? 'Bursting…' : 'Burst 60× @16ms'}
            </button>
          </div>
          <p className="muted">
            Turn the bridge OFF and click: if the canvas freezes while the
            counter (DOM) keeps counting, that confirms repaint is not automatic.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>
            Compare <code>commit</code> vs <code>paint</code> counts — they
            should track 1:1 with the bridge ON.
          </li>
          <li>
            With bridge OFF, does <code>paint</code> stay flat while{' '}
            <code>commit</code> climbs?
          </li>
          <li>After a burst, does the final drawn value equal the counter?</li>
        </ul>
      }
    >
      <CanvasStage
        key={manualRepaint ? 'manual' : 'auto'} // remount to re-bind bridge opts
        ref={stageRef}
        width={520}
        height={240}
        bridgeOptions={{
          manualRepaint,
          onPaint: () => {
            // Runs inside each paint. Record latency from last click.
            if (clickTs.current) {
              m.set(
                'click_to_paint_ms',
                Math.round((performance.now() - clickTs.current) * 100) / 100,
              );
              clickTs.current = 0;
            }
          },
        }}
      >
        <Counter count={count} manualRepaint={manualRepaint} />
      </CanvasStage>
    </TestLayout>
  );
}

function Counter({ count, manualRepaint }) {
  const m = useInstruments();
  // Report the value React has committed (DOM truth) so operators can compare
  // it against what's painted on the canvas.
  useEffect(() => {
    m.set('count', count);
  }, [count, m]);

  return (
    <div
      style={{
        width: 488,
        height: 208,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        background: '#0d1b2a',
        color: '#fff',
        borderRadius: 12,
        fontFamily: "'Space Grotesk', sans-serif",
      }}
    >
      <div style={{ fontSize: 12, letterSpacing: '0.1em', opacity: 0.6 }}>
        DRAWN COUNTER · bridge {manualRepaint ? 'ON' : 'OFF'}
      </div>
      <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1 }}>{count}</div>
      <div style={{ fontSize: 13, opacity: 0.7 }}>
        {count % 2 === 0 ? 'even' : 'odd'} · ×{count}
      </div>
    </div>
  );
}
