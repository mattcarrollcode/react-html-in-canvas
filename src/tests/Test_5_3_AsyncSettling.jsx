import { Suspense, useRef, useState, useCallback, useEffect } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.3 — Async content settling.
// The paint bridge repaints on React commits. But some updates change pixels
// WITHOUT a commit: an <img> finishing load, a web font swapping in. Those can
// leave the canvas stale. Here we (a) demonstrate the staleness and (b) show the
// fix: hook the settle event to redraw(). Suspense resolve and late setState DO
// cause commits, so they should repaint via the normal bridge.
export default function Test_5_3_AsyncSettling() {
  const stageRef = useRef(null);
  const m = useInstruments();
  const [autoRedraw, setAutoRedraw] = useState(true);
  const [nonce, setNonce] = useState(0); // bump to reset async content
  const [lateValue, setLateValue] = useState('(not set)');

  const reload = useCallback(() => {
    m.set('imgLoaded', 0);
    m.set('suspenseResolved', 0);
    m.set('manualRedrawNeeded', autoRedraw ? 0 : 1);
    setLateValue('(not set)');
    setNonce((n) => n + 1);
  }, [autoRedraw, m]);

  const onImgLoad = useCallback(() => {
    m.set('imgLoaded', 1);
    // The <img> load does NOT cause a React commit, so the bridge won't repaint
    // on its own. With autoRedraw ON we nudge it; with OFF we deliberately leave
    // it stale so the operator can see the gap.
    if (autoRedraw) stageRef.current?.redraw();
  }, [autoRedraw, m]);

  const fireLate = useCallback(() => {
    // A setState fired ~800ms after the click. This DOES cause a commit, so the
    // bridge repaints normally — contrast with the image case above.
    setTimeout(() => setLateValue(`late @ ${Math.round(performance.now())}`), 800);
  }, []);

  return (
    <TestLayout
      id="5.3"
      planRef="5.3"
      priority="🔴"
      title="Async content settling"
      hypothesis="Content that resolves after commit (image onload, web-font swap, Suspense resolve, late setState) repaints — but settles that don't cause a commit (img load) go stale without a manual nudge."
      method="Render a slow <img>, a Suspense boundary resolving after ~1s, and a late setState. Toggle 'auto-redraw on async settle' to expose the staleness when off."
      pass="All content appears once settled (with auto-redraw ON)."
      fail="With auto-redraw OFF the image never appears though it loaded (⇒ img.onload → requestPaint is required); Suspense/late-setState should still paint via commits."
      pinnedMetrics={['paint', 'commit', 'imgLoaded', 'suspenseResolved', 'manualRedrawNeeded']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={reload}>
              Reload async content
            </button>
          </div>
          <div className="control-row">
            <label className="check">
              <input
                type="checkbox"
                checked={autoRedraw}
                onChange={(e) => setAutoRedraw(e.target.checked)}
              />
              Auto-redraw on async settle
            </label>
          </div>
          <div className="control-row">
            <button className="btn" onClick={fireLate}>
              Fire late setState (+800ms)
            </button>
          </div>
          <p className="muted">
            Turn auto-redraw OFF, then Reload: the image loads (imgLoaded=1) but
            the canvas stays blank where it should be — that's the missing
            <code>onLoad → requestPaint</code> wiring.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Does the image appear without a manual redraw? (expected: no)</li>
          <li>Does the Suspense child appear after ~1s? (expected: yes, commit)</li>
          <li>Does the late setState value appear? (expected: yes, commit)</li>
        </ul>
      }
    >
      <CanvasStage
        ref={stageRef}
        width={480}
        height={360}
        bridgeOptions={{
          // Also request a paint when nonce changes (content reset).
          drawDeps: [nonce, lateValue],
        }}
      >
        <AsyncCard
          key={nonce}
          nonce={nonce}
          autoRedraw={autoRedraw}
          onImgLoad={onImgLoad}
          lateValue={lateValue}
        />
      </CanvasStage>
    </TestLayout>
  );
}

function AsyncCard({ nonce, autoRedraw, onImgLoad, lateValue }) {
  return (
    <div
      style={{
        width: 448,
        background: '#fff',
        color: '#1a2230',
        borderRadius: 12,
        border: '1px solid #cdd6e0',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ fontWeight: 700 }}>Async settling · run #{nonce}</div>

      <div>
        <div style={{ fontSize: 12, color: '#5a6675', marginBottom: 4 }}>
          Slow image (loads ~700ms after mount, no commit on load):
        </div>
        <SlowImage autoRedraw={autoRedraw} onLoad={onImgLoad} nonce={nonce} />
      </div>

      <div>
        <div style={{ fontSize: 12, color: '#5a6675', marginBottom: 4 }}>
          Suspense (resolves ~1s, causes commit):
        </div>
        <Suspense
          fallback={
            <div style={{ padding: 8, background: '#eef', borderRadius: 6 }}>
              ⏳ loading suspended content…
            </div>
          }
        >
          <SuspendedContent nonce={nonce} />
        </Suspense>
      </div>

      <div>
        <div style={{ fontSize: 12, color: '#5a6675' }}>Late setState value:</div>
        <code style={{ background: '#f4f7fb', color: '#1a2230' }}>{lateValue}</code>
      </div>
    </div>
  );
}

// An <img> whose src resolves after a delay. Loading does not re-render React.
function SlowImage({ onLoad, nonce }) {
  // Use a data-URI drawn after a delay via a state swap would cause a commit; to
  // simulate a *pure* async load we instead point at a large SVG with a cache
  // buster and rely on natural decode time. To make the effect reliable offline,
  // we delay setting src with a plain DOM timer (no React state) via ref.
  const imgRef = useRef(null);
  const started = useRef(false);
  if (!started.current) {
    started.current = true;
    setTimeout(() => {
      const el = imgRef.current;
      if (!el) return;
      el.src =
        "data:image/svg+xml;utf8," +
        encodeURIComponent(
          `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='90'>
            <defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
              <stop offset='0' stop-color='#58a6ff'/><stop offset='1' stop-color='#7ee787'/>
            </linearGradient></defs>
            <rect width='420' height='90' rx='10' fill='url(#g)'/>
            <text x='210' y='52' font-size='22' text-anchor='middle' fill='#04121f' font-family='sans-serif'>loaded image #${nonce}</text>
          </svg>`,
        );
    }, 700);
  }
  return (
    <img
      ref={imgRef}
      alt="slow"
      width={420}
      height={90}
      onLoad={onLoad}
      style={{ borderRadius: 10, background: '#f0f3f7', display: 'block' }}
    />
  );
}

// A component that suspends once per nonce, then resolves after ~1s.
const cache = new Map();
function SuspendedContent({ nonce }) {
  if (!cache.has(nonce)) {
    let resolve;
    const p = new Promise((r) => (resolve = r));
    const entry = { status: 'pending', promise: p };
    setTimeout(() => {
      entry.status = 'done';
      resolve();
    }, 1000);
    cache.set(nonce, entry);
  }
  const entry = cache.get(nonce);
  if (entry.status === 'pending') throw entry.promise;
  return <ResolvedBadge nonce={nonce} />;
}

function ResolvedBadge({ nonce }) {
  const m = useInstruments();
  useEffect(() => {
    m.set('suspenseResolved', 1);
  }, [m]);
  return (
    <div style={{ padding: 8, background: '#e6ffe9', borderRadius: 6 }}>
      ✅ suspended content resolved (run #{nonce})
    </div>
  );
}
