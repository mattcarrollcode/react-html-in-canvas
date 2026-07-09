import { useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.6 — Event hit-testing under transform.
// We draw the subtree at a deliberate OFFSET. The bridge writes the returned
// transform back to the element so the browser maps clicks/hover to the drawn
// location. Toggling applyTransform OFF should break hit-testing (clicks land at
// the layout box, not where you see the buttons). A grid of small buttons makes
// misalignment obvious.
export default function Test_5_6_HitTesting() {
  const stageRef = useRef(null);
  const m = useInstruments();
  const [offset, setOffset] = useState({ x: 160, y: 100 });
  const [applyTransform, setApplyTransform] = useState(true);
  const [last, setLast] = useState({ clicked: null, hovered: null });

  const rows = 4;
  const cols = 5;

  return (
    <TestLayout
      id="5.6"
      planRef="5.6"
      priority="🔴"
      title="Event hit-testing under transform"
      hypothesis="Clicks/hover/focus land on the correct drawn element even when drawn ≠ layout position — provided the returned transform is written back."
      method="Draw a grid of small buttons at an adjustable offset. Click/hover each; check which index fires. Toggle applyTransform OFF to see hits land at the layout box instead."
      pass="React handlers fire on the visually-correct button; pointer coords usable."
      fail="With applyTransform OFF (or a bug), clicks hit the wrong/no button; hover stuck; coords in layout space."
      pinnedMetrics={['clicks', 'lastClickedIndex', 'lastHoveredIndex', 'offsetX', 'offsetY', 'paint']}
      controls={
        <>
          <div className="control-row">
            <label className="check">
              <input
                type="checkbox"
                checked={applyTransform}
                onChange={(e) => setApplyTransform(e.target.checked)}
              />
              Apply transform write-back
            </label>
          </div>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 46 }}>offset X</span>
            <input
              type="range"
              min={0}
              max={300}
              value={offset.x}
              onChange={(e) => {
                const x = +e.target.value;
                setOffset((o) => ({ ...o, x }));
                m.set('offsetX', x);
              }}
            />
            <span style={{ fontSize: 12 }}>{offset.x}</span>
          </div>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 46 }}>offset Y</span>
            <input
              type="range"
              min={0}
              max={200}
              value={offset.y}
              onChange={(e) => {
                const y = +e.target.value;
                setOffset((o) => ({ ...o, y }));
                m.set('offsetY', y);
              }}
            />
            <span style={{ fontSize: 12 }}>{offset.y}</span>
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            last clicked:{' '}
            <span className="badge ok">{last.clicked ?? '—'}</span>{' '}
            last hovered:{' '}
            <span className="badge ok">{last.hovered ?? '—'}</span>
          </div>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Click each visible button; confirm its own index fires.</li>
          <li>Increase the offset — do hits still track the visual position?</li>
          <li>
            Turn OFF apply-transform: clicks should now miss (land at the layout
            origin), proving why the write-back matters.
          </li>
        </ul>
      }
    >
      <CanvasStage
        ref={stageRef}
        width={520}
        height={360}
        bridgeOptions={{ offset, applyTransform }}
      >
        <div
          style={{
            width: 300,
            background: '#0d1b2a',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div style={{ color: '#fff', fontSize: 12, marginBottom: 8, opacity: 0.7 }}>
            drawn at ({offset.x},{offset.y}) · transform {applyTransform ? 'ON' : 'OFF'}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gap: 6,
            }}
          >
            {Array.from({ length: rows * cols }, (_, i) => (
              <button
                key={i}
                onClick={() => {
                  m.inc('clicks');
                  m.set('lastClickedIndex', i);
                  setLast((l) => ({ ...l, clicked: i }));
                }}
                onPointerEnter={() => {
                  m.set('lastHoveredIndex', i);
                  setLast((l) => ({ ...l, hovered: i }));
                }}
                style={{
                  height: 40,
                  border: 'none',
                  borderRadius: 6,
                  background:
                    last.clicked === i
                      ? '#7ee787'
                      : last.hovered === i
                        ? '#58a6ff'
                        : '#26384a',
                  color: last.clicked === i ? '#04121f' : '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {i}
              </button>
            ))}
          </div>

          {/* Overlapping z-index targets to test stacking hit order. */}
          <div style={{ position: 'relative', height: 56, marginTop: 10 }}>
            <button
              onClick={() => {
                m.set('lastClickedIndex', 'under');
                setLast((l) => ({ ...l, clicked: 'under' }));
              }}
              style={{
                position: 'absolute',
                left: 0,
                top: 8,
                width: 160,
                height: 40,
                background: '#ff7b72',
                border: 'none',
                borderRadius: 6,
                color: '#04121f',
                fontWeight: 600,
              }}
            >
              under
            </button>
            <button
              onClick={() => {
                m.set('lastClickedIndex', 'over');
                setLast((l) => ({ ...l, clicked: 'over' }));
              }}
              style={{
                position: 'absolute',
                left: 80,
                top: 0,
                width: 160,
                height: 40,
                background: '#f0b429',
                border: 'none',
                borderRadius: 6,
                color: '#04121f',
                fontWeight: 600,
                zIndex: 2,
              }}
            >
              over (z:2)
            </button>
          </div>
        </div>
      </CanvasStage>
    </TestLayout>
  );
}
