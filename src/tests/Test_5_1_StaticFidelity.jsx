import { useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.1 — Static render fidelity.
// Render a rich, static subtree (text, flexbox, image, borders, box-shadow, web
// font, emoji, RTL) and draw it once. Compare against the same subtree in stable
// Chrome (DOM fallback) for a pixel diff. Watch for blur (DPR), missing async
// assets, clipped shadows, wrong bidi.
export default function Test_5_1_StaticFidelity() {
  const stageRef = useRef(null);
  const m = useInstruments();
  const [showControl, setShowControl] = useState(false);

  return (
    <TestLayout
      id="5.1"
      planRef="5.1"
      priority="🔴"
      title="Static render fidelity"
      hypothesis="A React-rendered subtree draws pixel-faithfully into the canvas."
      method="Render text, flexbox, image, borders, box-shadow, a web font, emoji, and RTL text. Draw once; compare vs the same DOM in stable Chrome (screenshot diff)."
      pass="Visual match within DPR tolerance; crisp text at devicePixelContentBoxSize."
      fail="Blur (DPR mis-size), missing fonts/images (async not repainted), clipped shadows, wrong RTL order."
      pinnedMetrics={['paint', 'commit', 'dpr']}
      controls={
        <>
          <div className="control-row">
            <button
              className="btn"
              onClick={() => {
                stageRef.current?.redraw();
                m.set('dpr', stageRef.current?.dpr);
              }}
            >
              Force redraw
            </button>
          </div>
          <div className="control-row">
            <label className="check">
              <input
                type="checkbox"
                checked={showControl}
                onChange={(e) => setShowControl(e.target.checked)}
              />
              Show DOM control (side-by-side)
            </label>
          </div>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Screenshot this canvas and the DOM control; diff them.</li>
          <li>
            Check text crispness at 1× and 2× DPR (zoom the browser to force DPR
            change).
          </li>
          <li>Confirm the RTL line renders right-to-left.</li>
          <li>Confirm the image and web font appear (see Test 5.3 for async).</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">Drawn into canvas</div>
          <CanvasStage ref={stageRef} width={520} height={400}>
            <FidelityCard />
          </CanvasStage>
        </div>
        {showControl && (
          <div>
            <div className="stage-label">DOM control (no canvas)</div>
            <div
              style={{
                width: 520,
                height: 400,
                border: '1px solid #3d4a5a',
                borderRadius: 8,
                padding: 16,
                background:
                  'repeating-conic-gradient(#12161c 0% 25%, #0c0f14 0% 50%) 50% / 24px 24px',
              }}
            >
              <FidelityCard />
            </div>
          </div>
        )}
      </div>
    </TestLayout>
  );
}

// The subtree under test — deliberately exercises many rendering features.
function FidelityCard() {
  return (
    <div
      style={{
        width: 448,
        background: 'linear-gradient(135deg, #ffffff 0%, #eef3f8 100%)',
        color: '#1a2230',
        borderRadius: 12,
        border: '1px solid #cdd6e0',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35), 0 2px 4px rgba(0,0,0,0.2)',
        padding: 18,
        fontFamily: "'Space Grotesk', system-ui, sans-serif",
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <img
          src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%2358a6ff'/%3E%3Cstop offset='1' stop-color='%237ee787'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='48' height='48' rx='10' fill='url(%23g)'/%3E%3Ctext x='24' y='32' font-size='24' text-anchor='middle' fill='white'%3E%E2%9A%9B%3C/text%3E%3C/svg%3E"
          width={48}
          height={48}
          alt="logo"
          style={{ borderRadius: 10, flex: 'none' }}
        />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 18 }}>
            Fidelity Card ✨🎨🚀
          </div>
          <div style={{ color: '#5a6675', fontSize: 13 }}>
            text · flex · image · shadow · bidi
          </div>
        </div>
      </div>

      <p style={{ fontSize: 14, lineHeight: 1.6, margin: '14px 0 8px' }}>
        The quick brown fox jumps over the lazy dog. Multi-line paragraph text
        with <b>bold</b>, <i>italic</i>, and{' '}
        <span style={{ color: '#2f6fed' }}>colored</span> runs to check layout.
      </p>

      <p
        dir="rtl"
        lang="ar"
        style={{
          fontFamily: "'Noto Naskh Arabic', serif",
          fontSize: 16,
          margin: '8px 0',
          padding: '6px 10px',
          background: '#f4f7fb',
          borderRadius: 6,
        }}
      >
        مرحبا بالعالم — هذا نص عربي لاختبار الاتجاه من اليمين إلى اليسار.
      </p>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {['#58a6ff', '#7ee787', '#f0b429', '#ff7b72'].map((c) => (
          <div
            key={c}
            style={{
              flex: 1,
              height: 28,
              background: c,
              borderRadius: 6,
              boxShadow: 'inset 0 -3px 6px rgba(0,0,0,0.2)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
