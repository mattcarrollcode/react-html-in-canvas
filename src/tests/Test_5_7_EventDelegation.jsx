import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.7 — React event delegation & root placement.
// React 17+ attaches ONE delegated listener per event type to the root
// container; synthetic events fire as the native event bubbles up to it. Drawing
// a subtree into a canvas may or may not preserve that bubble path — especially
// for content portaled from OUTSIDE the canvas into a canvas child. We compare:
//   (a) in-canvas subtree (normal): onClick handlers on drawn buttons.
//   (b) portal into a canvas child: React tree whose fiber parent is elsewhere.
//   (c) document-level listener vs React synthetic + stopPropagation.
export default function Test_5_7_EventDelegation() {
  const m = useInstruments();
  const [stopProp, setStopProp] = useState(false);
  const portalHostRef = useRef(null);
  const [portalReady, setPortalReady] = useState(false);

  // Document-level click listener (outside-click pattern). If React
  // stopPropagation() truly stops the native event, this should NOT fire.
  useEffect(() => {
    const onDoc = () => m.inc('docClicks');
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, [m]);

  // Reveal the portal target once the canvas child is mounted.
  useEffect(() => {
    setPortalReady(true);
  }, []);

  return (
    <TestLayout
      id="5.7"
      planRef="5.7"
      priority="🟠"
      title="React event delegation & root placement"
      hypothesis="React delegated listeners still receive bubbled events from a drawn subtree, including content portaled into a canvas child."
      method="Three regions: (a) normal in-canvas buttons, (b) buttons portaled into a canvas child, (c) a button toggling stopPropagation vs a document-level click listener. Count fires per region."
      pass="onClick fires in (a) and (b); stopPropagation in (c) prevents the document listener."
      fail="Portal case drops clicks (bubble path broken by the canvas boundary); stopPropagation behaves differently than in normal DOM."
      pinnedMetrics={['rootClicks', 'portalClicks', 'docClicks', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <label className="check">
              <input
                type="checkbox"
                checked={stopProp}
                onChange={(e) => setStopProp(e.target.checked)}
              />
              stopPropagation() in region C
            </label>
          </div>
          <p className="muted">
            Watch <code>docClicks</code>: with stopPropagation ON, clicking region
            C's button should not increment it (if the canvas boundary preserves
            normal bubbling semantics).
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Do region A (in-canvas) clicks register? (baseline)</li>
          <li>Do region B (portaled-in) clicks register? (bubble across boundary)</li>
          <li>
            Does stopPropagation in C stop the document listener? Compare vs
            normal DOM behavior.
          </li>
        </ul>
      }
    >
      <CanvasStage width={520} height={360}>
        <div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Region title="A · in-canvas subtree" color="#26384a">
            <button
              className="btn btn-primary"
              onClick={() => m.inc('rootClicks')}
            >
              root onClick (rootClicks)
            </button>
          </Region>

          <Region title="B · createPortal into this canvas child" color="#2a2340">
            {/* The portal host lives inside the drawn subtree; content mounted
                into it via createPortal has its React-fiber parent OUTSIDE the
                canvas (rendered below), testing whether delegation bridges the
                boundary. */}
            <div ref={portalHostRef} />
          </Region>

          <Region title="C · stopPropagation vs document listener" color="#40233a">
            <button
              className="btn"
              onClick={(e) => {
                if (stopProp) e.stopPropagation();
                m.inc('rootClicks');
              }}
            >
              click me (stopProp {stopProp ? 'ON' : 'OFF'})
            </button>
          </Region>
        </div>
      </CanvasStage>

      {/* Portaled content — fiber parent is HERE (outside the canvas), DOM parent
          is the canvas child above. */}
      {portalReady &&
        portalHostRef.current &&
        createPortal(
          <button className="btn btn-primary" onClick={() => m.inc('portalClicks')}>
            portal onClick (portalClicks)
          </button>,
          portalHostRef.current,
        )}
    </TestLayout>
  );
}

function Region({ title, color, children }) {
  return (
    <div style={{ background: color, borderRadius: 10, padding: 12 }}>
      <div style={{ color: '#fff', fontSize: 12, opacity: 0.7, marginBottom: 8 }}>
        {title}
      </div>
      {children}
    </div>
  );
}
