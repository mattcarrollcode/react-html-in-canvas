import { useEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.9 — Focus, tab order, selection.
// Keyboard focus, tab order, programmatic ref.focus(), and text selection must
// work on drawn content. We track focus via onFocus and cross-check against
// document.activeElement (they should agree). The operator verifies the focus
// ring appears at the DRAWN position (not the layout box) and that find-in-page
// locates drawn text.
export default function Test_5_9_FocusSelection() {
  const m = useInstruments();
  const field3Ref = useRef(null);
  const field1Ref = useRef(null);
  const [focused, setFocused] = useState('(none)');

  // Poll document.activeElement so operators can see it diverge from React's
  // notion of focus if the canvas boundary interferes.
  useEffect(() => {
    const id = setInterval(() => {
      const a = document.activeElement;
      m.set(
        'activeElementId',
        a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}` : 'none',
      );
    }, 300);
    return () => clearInterval(id);
  }, [m]);

  const onFocus = (name) => () => {
    m.inc('focusEvents');
    setFocused(name);
  };

  return (
    <TestLayout
      id="5.9"
      planRef="5.9"
      priority="🟠"
      title="Focus, tab order, selection"
      hypothesis="Keyboard focus, tab order, ref.focus(), and text selection work on drawn content, with the focus ring at the drawn position."
      method="Multi-field form drawn in-canvas. Tab/Shift+Tab through it; focus field 3 via ref; select-all field 1; drag-select the paragraph; Cmd/Ctrl+F to find drawn text."
      pass="Focus ring visible at draw position; tab order sane; find-in-page highlights; onFocus agrees with document.activeElement."
      fail="Focus ring at layout box; selection anchors wrong; find-in-page can't locate text; activeElement diverges."
      pinnedMetrics={['focusEvents', 'activeElementId', 'tabPresses', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button
              className="btn btn-primary"
              onClick={() => field3Ref.current?.focus()}
            >
              Focus field 3 via ref
            </button>
          </div>
          <div className="control-row">
            <button
              className="btn"
              onClick={() => {
                field1Ref.current?.focus();
                field1Ref.current?.select();
              }}
            >
              Select all in field 1
            </button>
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            React focus: <span className="badge ok">{focused}</span>
          </div>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Tab through the fields — is the order sane and the ring visible?</li>
          <li>Is the focus ring at the drawn location or the layout box?</li>
          <li>Does “Focus field 3 via ref” move focus (and the ring)?</li>
          <li>Drag-select the paragraph — does selection anchor correctly?</li>
          <li>Cmd/Ctrl+F a word from the paragraph — is it found/highlighted?</li>
          <li>Does React focus match <code>activeElementId</code>?</li>
        </ul>
      }
    >
      <CanvasStage width={480} height={380}>
        <div
          style={{
            width: 448,
            background: '#fff',
            color: '#1a2230',
            borderRadius: 12,
            border: '1px solid #cdd6e0',
            padding: 16,
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') m.inc('tabPresses');
          }}
        >
          <div className="field">
            <label htmlFor="f1">Field 1</label>
            <input id="f1" ref={field1Ref} onFocus={onFocus('field1')} defaultValue="select me all" />
          </div>
          <div className="field">
            <label htmlFor="f2">Field 2</label>
            <input id="f2" onFocus={onFocus('field2')} placeholder="tab target 2" />
          </div>
          <div className="field">
            <label htmlFor="f3">Field 3 (ref target)</label>
            <input id="f3" ref={field3Ref} onFocus={onFocus('field3')} placeholder="focused via ref" />
          </div>
          <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
            <button className="btn" onFocus={onFocus('btnA')}>Button A</button>
            <button className="btn" onFocus={onFocus('btnB')}>Button B</button>
          </div>
          <p style={{ fontSize: 13, color: '#33404f', userSelect: 'text' }}>
            Selectable & findable text: pangram sentinel “xyzzy-canvas-42”. Try
            Cmd/Ctrl+F for <b>xyzzy</b>, and drag to select this sentence.
          </p>
        </div>
      </CanvasStage>
    </TestLayout>
  );
}
