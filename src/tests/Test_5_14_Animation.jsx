import { useEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments, useFpsMeter } from '../lib/instrument.js';

// Test 5.14 — Animation & continuous paint.
// CSS animations freeze in-canvas (paint is JS-driven), so animation must be
// React/JS-driven: a rAF loop that setStates each frame, whose commit triggers
// the paint bridge's requestPaint. We drive N boxes with a sine wave and measure
// FPS in-canvas vs a plain-DOM control at 1/10/50 elements to expose the
// per-frame drawElementImage cost.
export default function Test_5_14_Animation() {
  const m = useInstruments();
  const [running, setRunning] = useState(true);
  const [count, setCount] = useState(10);
  const [phase, setPhase] = useState(0);
  useFpsMeter(running);

  // rAF loop advancing the animation phase; each tick is a commit.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const loop = () => {
      setPhase((p) => p + 0.05);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  useEffect(() => {
    m.set('animElements', count);
    m.set('running', running ? 1 : 0);
  }, [count, running, m]);

  return (
    <TestLayout
      id="5.14"
      planRef="5.14"
      priority="🟡"
      title="Animation & continuous paint"
      hypothesis="React-driven animation (rAF + setState) can drive a continuous requestPaint loop at acceptable FPS, though per-frame drawElementImage adds main-thread cost."
      method="Animate N boxes with a rAF→setState loop, in-canvas vs a plain-DOM control. Measure FPS at 1/10/50 elements."
      pass="Smooth animation in-canvas; FPS acceptable and comparable to DOM at low counts."
      fail="FPS collapses as N grows (per-frame element→canvas cost); jank; dropped frames vs DOM."
      pinnedMetrics={['fps', 'animElements', 'running', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={() => setRunning((r) => !r)}>
              {running ? 'Stop' : 'Start'}
            </button>
          </div>
          <div className="control-row">
            {[1, 10, 50].map((n) => (
              <button
                key={n}
                className="btn"
                onClick={() => setCount(n)}
                style={count === n ? { borderColor: 'var(--accent)' } : null}
              >
                {n} el
              </button>
            ))}
          </div>
          <p className="muted">
            Compare the <code>fps</code> metric between the in-canvas stage and the
            DOM control below at each element count.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Is the in-canvas animation smooth at 1 / 10 / 50 elements?</li>
          <li>How far does FPS drop vs the DOM control as N grows?</li>
          <li>Do paint and commit counts climb together (bridge keeping up)?</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">In-canvas (drawn)</div>
          <CanvasStage width={360} height={260}>
            <Boxes count={count} phase={phase} />
          </CanvasStage>
        </div>
        <div>
          <div className="stage-label">DOM control (not drawn)</div>
          <div
            style={{
              width: 360,
              height: 260,
              border: '1px solid #3d4a5a',
              borderRadius: 8,
              position: 'relative',
              overflow: 'hidden',
              background: '#0d1b2a',
            }}
          >
            <Boxes count={count} phase={phase} plain />
          </div>
        </div>
      </div>
    </TestLayout>
  );
}

function Boxes({ count, phase, plain }) {
  const width = plain ? 360 : 344;
  return (
    <div
      style={{
        position: 'relative',
        width,
        height: 244,
        ...(plain ? null : { background: '#0d1b2a', borderRadius: 8 }),
      }}
    >
      {Array.from({ length: count }, (_, i) => {
        const t = phase + i * 0.4;
        const x = (width / 2 - 16) * (1 + Math.sin(t)) * 0.5;
        const y = 100 * (1 + Math.cos(t * 0.9)) + 10;
        const hue = (i * 40 + phase * 20) % 360;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: 24,
              height: 24,
              borderRadius: 6,
              background: `hsl(${hue} 70% 55%)`,
              willChange: 'left, top',
            }}
          />
        );
      })}
    </div>
  );
}
