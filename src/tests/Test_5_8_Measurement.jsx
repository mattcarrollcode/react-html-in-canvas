import { useEffect, useRef, useState } from 'react';
import { FixedSizeList } from 'react-window';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.8 — DOM measurement correctness.
// Prediction: getBoundingClientRect / IntersectionObserver / ref measurement
// return the element's LAYOUT box, not where it was DRAWN. Anything that
// positions by measurement (popovers, tooltips, virtualization, drag) is then
// offset by the draw transform. We draw at an offset and compare the measured
// rect against the visible position; a nonzero delta confirms the gap.
export default function Test_5_8_Measurement() {
  const m = useInstruments();
  const [offset, setOffset] = useState({ x: 140, y: 80 });
  const btnRef = useRef(null);
  const [popover, setPopover] = useState(null);
  const ioTargetRef = useRef(null);

  // Report the button's measured rect vs the draw offset.
  const measure = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    m.set('rectX', Math.round(r.x));
    m.set('rectY', Math.round(r.y));
    m.set('offsetX', offset.x);
    m.set('offsetY', offset.y);
    // If the rect tracked the drawn position, moving the offset would move the
    // rect by the same amount. We can't know absolute draw coords here, but the
    // popover placed at the rect visually reveals whether it lands on the button.
    setPopover({ x: r.x, y: r.bottom + 4 });
  };

  useEffect(() => {
    const el = ioTargetRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          m.set('ioIntersecting', e.isIntersecting ? 1 : 0);
          m.set('ioRatio', Math.round(e.intersectionRatio * 100) / 100);
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [m]);

  return (
    <TestLayout
      id="5.8"
      planRef="5.8"
      priority="🟠"
      title="DOM measurement correctness"
      hypothesis="getBoundingClientRect / IntersectionObserver / ref measurement return LAYOUT-space values, not the drawn position — so popovers and virtualization misposition."
      method="Draw a subtree at an offset. Place a popover using getBoundingClientRect; compare rect vs visible position. Render a react-window virtualized list. Observe an element with IntersectionObserver."
      pass="Overlays land on the visual element; virtualization computes the correct window; IO reflects drawn visibility."
      fail="Nonzero rect↔visual delta ⇒ popover lands off the button; IO reports wrong visibility; list window wrong."
      pinnedMetrics={['rectX', 'rectY', 'offsetX', 'offsetY', 'ioIntersecting', 'paint']}
      controls={
        <>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 46 }}>offset X</span>
            <input type="range" min={0} max={300} value={offset.x}
              onChange={(e) => setOffset((o) => ({ ...o, x: +e.target.value }))} />
            <span style={{ fontSize: 12 }}>{offset.x}</span>
          </div>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 46 }}>offset Y</span>
            <input type="range" min={0} max={160} value={offset.y}
              onChange={(e) => setOffset((o) => ({ ...o, y: +e.target.value }))} />
            <span style={{ fontSize: 12 }}>{offset.y}</span>
          </div>
          <div className="control-row">
            <button className="btn btn-primary" onClick={measure}>
              Place popover at getBoundingClientRect
            </button>
          </div>
          <p className="muted">
            If the popover appears at the top-left of the canvas instead of under
            the button, measurement is layout-space — the predicted failure.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Does the popover land under the button, or at the layout origin?</li>
          <li>Scroll the virtualized list — are the right rows rendered?</li>
          <li>Does <code>ioIntersecting</code> match what you actually see?</li>
        </ul>
      }
    >
      <CanvasStage width={520} height={420} bridgeOptions={{ offset }}>
        <div style={{ width: 320, background: '#fff', color: '#1a2230', borderRadius: 12, padding: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>
            Measurement · drawn at ({offset.x},{offset.y})
          </div>

          <button
            ref={btnRef}
            className="btn"
            style={{ background: '#58a6ff', color: '#04121f', border: 'none' }}
          >
            popover anchor button
          </button>

          <div style={{ marginTop: 12, fontSize: 12, color: '#5a6675' }}>
            react-window virtualized list (2000 rows):
          </div>
          <div style={{ border: '1px solid #cdd6e0', borderRadius: 8, marginTop: 4 }}>
            <FixedSizeList height={120} width={292} itemCount={2000} itemSize={28}>
              {({ index, style }) => (
                <div
                  style={{
                    ...style,
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 10,
                    fontSize: 13,
                    background: index % 2 ? '#f4f7fb' : '#fff',
                  }}
                >
                  row #{index}
                </div>
              )}
            </FixedSizeList>
          </div>

          <div
            ref={ioTargetRef}
            style={{
              marginTop: 12,
              padding: 8,
              background: '#eef7ee',
              borderRadius: 6,
              fontSize: 12,
            }}
          >
            IntersectionObserver target
          </div>
        </div>
      </CanvasStage>

      {/* Popover rendered in normal DOM at the measured rect — reveals whether
          the measured coordinates point at the drawn button. */}
      {popover && (
        <div
          style={{
            position: 'fixed',
            left: popover.x,
            top: popover.y,
            background: '#ff7b72',
            color: '#04121f',
            padding: '4px 10px',
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 600,
            zIndex: 1000,
            pointerEvents: 'none',
          }}
        >
          popover @ rect ({Math.round(popover.x)},{Math.round(popover.y)})
        </div>
      )}
    </TestLayout>
  );
}
