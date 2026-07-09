import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.13 — Portals, providers & context.
// Context should flow by fiber position, not DOM position — so a consumer
// portaled INTO the canvas child (but whose fiber parent is the page root) should
// still read the provider. We also open a "modal" from inside the drawn content
// that portals to document.body (outside the canvas) to see where it renders.
const ThemeCtx = createContext(null);

export default function Test_5_13_PortalsContext() {
  const m = useInstruments();
  const [theme, setTheme] = useState({ color: '#58a6ff', version: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const portalHostRef = useRef(null);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => setPortalReady(true), []);
  useEffect(() => {
    m.set('themeVersion', theme.version);
    m.set('modalOpen', modalOpen ? 1 : 0);
  }, [theme.version, modalOpen, m]);

  const bump = () =>
    setTheme((t) => ({
      color: t.color === '#58a6ff' ? '#7ee787' : '#58a6ff',
      version: t.version + 1,
    }));

  return (
    <ThemeCtx.Provider value={theme}>
      <TestLayout
        id="5.13"
        planRef="5.13"
        priority="🟡"
        title="Portals, providers & context"
        hypothesis="Context flows by fiber position, so a consumer portaled into the canvas child still reads the provider; a body-portaled modal renders outside the canvas."
        method="Provider at page root. A consumer inside the canvas subtree; another consumer portaled from the root INTO the canvas child; a modal portaled from inside the drawn content to document.body. Update the theme from outside and confirm all consumers update."
        pass="Both in-canvas and portaled consumers reflect theme changes; context survives the portal boundary."
        fail="Context lost across the portal; body-portaled modal mislocated; nested portals misbehave."
        pinnedMetrics={['themeVersion', 'modalOpen', 'paint', 'commit']}
        controls={
          <>
            <div className="control-row">
              <button className="btn btn-primary" onClick={bump}>
                Toggle theme (v{theme.version})
              </button>
            </div>
            <div style={{ fontSize: 13 }}>
              current theme color:{' '}
              <span className="badge ok" style={{ color: theme.color }}>
                {theme.color}
              </span>
            </div>
          </>
        }
        notes={
          <ul className="notes-list">
            <li>Do BOTH consumers (in-canvas + portaled-in) recolor on toggle?</li>
            <li>Open the modal from inside the drawn card — where does it appear?</li>
            <li>Does the body-portaled modal read the theme too?</li>
          </ul>
        }
      >
        <CanvasStage width={480} height={340}>
          <div style={{ width: 448, background: '#0d1b2a', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ color: '#fff', fontSize: 12, opacity: 0.7 }}>
              Drawn subtree
            </div>

            <ThemedConsumer label="in-canvas consumer (direct child)" />

            <div>
              <div style={{ color: '#fff', fontSize: 11, opacity: 0.6, marginBottom: 4 }}>
                portal host (content mounted from page root):
              </div>
              <div ref={portalHostRef} />
            </div>

            <button className="btn" onClick={() => setModalOpen(true)}>
              Open modal (portals to body)
            </button>
          </div>
        </CanvasStage>

        {/* Consumer whose fiber parent is the page root, DOM parent is in-canvas. */}
        {portalReady &&
          portalHostRef.current &&
          createPortal(
            <ThemedConsumer label="portaled-in consumer (fiber parent = root)" />,
            portalHostRef.current,
          )}

        {/* Modal portaled to body — outside the canvas entirely. */}
        {modalOpen &&
          createPortal(
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2000,
              }}
              onClick={() => setModalOpen(false)}
            >
              <div
                style={{
                  background: '#fff',
                  color: '#1a2230',
                  padding: 24,
                  borderRadius: 12,
                  minWidth: 280,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <h3 style={{ marginTop: 0 }}>Modal (portaled to body)</h3>
                <ThemedConsumer label="modal consumer (also reads theme)" dark />
                <button className="btn" style={{ marginTop: 12 }} onClick={() => setModalOpen(false)}>
                  Close
                </button>
              </div>
            </div>,
            document.body,
          )}
      </TestLayout>
    </ThemeCtx.Provider>
  );
}

function ThemedConsumer({ label, dark }) {
  const theme = useContext(ThemeCtx);
  const ok = theme != null;
  return (
    <div
      style={{
        padding: 10,
        borderRadius: 8,
        background: ok ? theme.color : '#888',
        color: '#04121f',
        fontWeight: 600,
        fontSize: 13,
        border: dark ? '1px solid #cdd6e0' : 'none',
      }}
    >
      {label}: {ok ? `theme v${theme.version} (${theme.color})` : 'NO CONTEXT ❌'}
    </div>
  );
}
