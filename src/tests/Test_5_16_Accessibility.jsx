import { useEffect, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.16 — Accessibility tree.
// The `layoutsubtree` attribute is what exposes drawn content to the a11y tree.
// This is a manual-inspection test: render semantically rich content with live
// ARIA state, then verify (via DevTools a11y pane + a screen reader) that nodes,
// roles, labels, and live-region updates surface. We mirror the ARIA state in the
// side panel so the operator can compare against the tooling.
export default function Test_5_16_Accessibility() {
  const m = useInstruments();
  const [pressed, setPressed] = useState(false);
  const [live, setLive] = useState('idle');
  const [ticks, setTicks] = useState(0);

  // Periodically update an aria-live region so the operator can check
  // announcements.
  useEffect(() => {
    const id = setInterval(() => {
      setTicks((t) => {
        const nt = t + 1;
        setLive(`update #${nt} at ${new Date().toLocaleTimeString()}`);
        m.inc('liveRegionUpdates');
        return nt;
      });
    }, 3000);
    return () => clearInterval(id);
  }, [m]);

  useEffect(() => {
    m.set('ariaPressed', pressed ? 1 : 0);
  }, [pressed, m]);

  return (
    <TestLayout
      id="5.16"
      planRef="5.16"
      priority="🟡"
      title="Accessibility tree"
      hypothesis="React-authored ARIA (roles, aria-*, labels) is exposed via layoutsubtree to the a11y tree, and live regions announce."
      method="Draw headings, a labeled form, an aria-pressed toggle, an aria-live region, a list with roles, and an image with alt. Inspect the Chrome a11y pane and run a screen reader."
      pass="Nodes appear in the a11y tree with correct roles/labels; aria-pressed reflects state; live region announces."
      fail="Nodes missing from the a11y tree; labels dropped; live region silent."
      pinnedMetrics={['liveRegionUpdates', 'ariaPressed', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={() => setPressed((p) => !p)}>
              Toggle aria-pressed ({String(pressed)})
            </button>
          </div>
          <div className="control-row">
            <button
              className="btn"
              onClick={() => {
                setLive(`manual update at ${new Date().toLocaleTimeString()}`);
                m.inc('liveRegionUpdates');
              }}
            >
              Update live region now
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 8 }}>
            Current ARIA state (compare vs a11y tooling):
          </div>
          <ul style={{ fontSize: 12, paddingLeft: 18, margin: '4px 0' }}>
            <li>aria-pressed = {String(pressed)}</li>
            <li>live text = “{live}”</li>
          </ul>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Open DevTools → Elements → Accessibility pane; find the drawn nodes.</li>
          <li>Do headings, the labeled input, and roles appear correctly?</li>
          <li>Does the toggle button expose aria-pressed to the tree?</li>
          <li>With a screen reader on, is the live region announced on update?</li>
          <li>Note: <code>layoutsubtree</code> is what enables this exposure.</li>
        </ul>
      }
    >
      <CanvasStage width={480} height={420}>
        <div
          style={{ width: 448, background: '#fff', color: '#1a2230', borderRadius: 12, padding: 16 }}
        >
          <h1 style={{ fontSize: 20, margin: '0 0 4px' }}>Accessible region</h1>
          <h2 style={{ fontSize: 15, margin: '0 0 12px', color: '#5a6675' }}>
            semantics for the a11y tree
          </h2>

          <form onSubmit={(e) => e.preventDefault()}>
            <div className="field">
              <label htmlFor="a11y-name">Full name</label>
              <input id="a11y-name" aria-describedby="a11y-hint" />
              <span id="a11y-hint" style={{ fontSize: 11, color: '#5a6675' }}>
                as it appears on your ID
              </span>
            </div>
          </form>

          <button
            aria-pressed={pressed}
            onClick={() => setPressed((p) => !p)}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid #b9c2cc',
              background: pressed ? '#58a6ff' : '#eef',
              color: '#04121f',
              fontWeight: 600,
            }}
          >
            Toggle (aria-pressed={String(pressed)})
          </button>

          <ul role="list" style={{ marginTop: 12, paddingLeft: 18, fontSize: 13 }}>
            <li role="listitem">alpha</li>
            <li role="listitem">bravo</li>
            <li role="listitem">charlie</li>
          </ul>

          <img
            src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='30'%3E%3Crect width='60' height='30' rx='6' fill='%237ee787'/%3E%3C/svg%3E"
            alt="a small green rounded rectangle"
            width={60}
            height={30}
            style={{ marginTop: 8 }}
          />

          <div
            aria-live="polite"
            style={{
              marginTop: 12,
              padding: 8,
              background: '#eef7ee',
              borderRadius: 6,
              fontSize: 13,
            }}
          >
            live: {live}
          </div>
        </div>
      </CanvasStage>
    </TestLayout>
  );
}
