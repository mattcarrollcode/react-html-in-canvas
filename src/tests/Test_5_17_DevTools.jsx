import { useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.17 — DevTools inspectability.
// Manual test: render clearly-named nested components with distinctive props and
// state, then verify (1) React DevTools shows them and lets you edit props/hooks,
// (2) Chrome "Inspect element" can select the drawn nodes, (3) live style edits
// in the Elements panel repaint the canvas. We surface state in the side panel to
// cross-check against what DevTools reports.
export default function Test_5_17_DevTools() {
  const m = useInstruments();
  const [textProp, setTextProp] = useState('hello-devtools');
  const [widgetCount, setWidgetCount] = useState(2);

  return (
    <TestLayout
      id="5.17"
      planRef="5.17"
      priority="🟡"
      title="DevTools inspectability"
      hypothesis="React DevTools and Chrome Elements/inspect work on drawn content, including live prop/state/style edits."
      method="Draw named nested components (InspectMe → NestedWidget) with distinctive props/state. Use React DevTools and Chrome inspect; try editing props and live styles."
      pass="Components appear in React DevTools; inspect selects drawn nodes; live style edits repaint."
      fail="Drawn nodes opaque to inspect; DevTools can't find components; style edits don't repaint."
      pinnedMetrics={['widgetCount', 'stateValue', 'paint', 'commit']}
      controls={
        <>
          <div className="field">
            <label>textProp passed to InspectMe</label>
            <input value={textProp} onChange={(e) => setTextProp(e.target.value)} />
          </div>
          <div className="control-row">
            <button className="btn" onClick={() => setWidgetCount((c) => c + 1)}>
              Add widget
            </button>
            <button
              className="btn"
              onClick={() => setWidgetCount((c) => Math.max(0, c - 1))}
            >
              Remove widget
            </button>
          </div>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Open React DevTools — can you find <code>InspectMe</code> / <code>NestedWidget</code>?</li>
          <li>Can you view and EDIT their props/hooks live?</li>
          <li>Use Chrome “Inspect element” and click the drawn content — does it select a node?</li>
          <li>Edit a style in the Elements panel — does the canvas repaint?</li>
        </ul>
      }
    >
      <CanvasStage width={480} height={340}>
        <InspectMe textProp={textProp} onState={(v) => m.set('stateValue', v)}>
          {Array.from({ length: widgetCount }, (_, i) => (
            <NestedWidget key={i} index={i} />
          ))}
        </InspectMe>
      </CanvasStage>
    </TestLayout>
  );
}

function InspectMe({ textProp, children, onState }) {
  const [count, setCount] = useState(0);
  const bump = () => {
    setCount((c) => {
      onState?.(c + 1);
      return c + 1;
    });
  };
  return (
    <div
      data-testid="inspect-me"
      style={{ width: 448, background: '#0d1b2a', color: '#fff', borderRadius: 12, padding: 16 }}
    >
      <div style={{ fontWeight: 700, marginBottom: 8 }}>
        &lt;InspectMe textProp=&quot;{textProp}&quot; count={count} /&gt;
      </div>
      <button className="btn btn-primary" onClick={bump}>
        bump count ({count})
      </button>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {children}
      </div>
    </div>
  );
}

function NestedWidget({ index }) {
  const [on, setOn] = useState(false);
  return (
    <button
      data-testid={`widget-${index}`}
      onClick={() => setOn((v) => !v)}
      style={{
        width: 96,
        height: 60,
        borderRadius: 8,
        border: 'none',
        background: on ? '#7ee787' : '#26384a',
        color: on ? '#04121f' : '#fff',
        fontWeight: 600,
      }}
    >
      widget {index}
      <div style={{ fontSize: 11, opacity: 0.7 }}>{on ? 'on' : 'off'}</div>
    </button>
  );
}
