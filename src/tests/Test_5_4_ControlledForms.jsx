import { useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.4 — Controlled inputs & forms (the headline use case).
// The full loop: keystroke → DOM input event → React onChange → setState →
// re-render → commit → requestPaint → paint. If any link is slow or dropped, a
// controlled input will lag, reset, or misplace its caret. We instrument the
// keystroke→paint latency and show committed React state (outside the canvas) so
// the operator can compare it against the drawn pixels.
export default function Test_5_4_ControlledForms() {
  const stageRef = useRef(null);
  const m = useInstruments();
  const [form, setForm] = useState({
    text: '',
    area: '',
    select: 'react',
    checked: false,
    radio: 'a',
  });

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    m.inc('onChangeCount');
    setForm((f) => ({ ...f, [k]: v }));
  };

  // Mark on keydown; the bridge's onPaint measures the delta to the next paint.
  const onKeyDown = () => m.mark('keystroke');

  return (
    <TestLayout
      id="5.4"
      planRef="5.4"
      priority="🔴"
      title="Controlled inputs & forms"
      hypothesis="The full loop type→onChange→setState→re-render→repaint works for controlled inputs, with usable caret and native selection."
      method="Controlled input/textarea/select/checkbox/radio drawn in-canvas, plus one uncontrolled input as control. Type, paste, select-all, right-click, IME. Compare committed React state (shown outside canvas) vs painted pixels."
      pass="Characters appear; caret correct; onChange fires; native selection/copy/paste and find-in-page work over drawn text."
      fail="Controlled value lags/resets (repaint vs state race); caret misplaced under transform; composition events dropped."
      pinnedMetrics={['onChangeCount', 'keystroke_to_paint_ms', 'compositionEvents', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button
              className="btn"
              onClick={() =>
                setForm({ text: '', area: '', select: 'react', checked: false, radio: 'a' })
              }
            >
              Clear form
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
            Committed React state (NOT in canvas — compare vs pixels):
          </div>
          <pre
            style={{
              background: 'var(--bg-elev-2)',
              padding: 8,
              borderRadius: 6,
              fontSize: 11,
              overflow: 'auto',
              color: 'var(--accent-2)',
            }}
          >
            {JSON.stringify(form, null, 2)}
          </pre>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Type fast: does the drawn text keep up, or lag/reset?</li>
          <li>Is the caret positioned correctly within the drawn input?</li>
          <li>Select text with the mouse, Cmd/Ctrl+C — does native copy work?</li>
          <li>Right-click a field — does the native context menu appear?</li>
          <li>Try IME/dead keys — do composition events fire (metric)?</li>
          <li>Cmd/Ctrl+F for a typed word — does find-in-page highlight it?</li>
        </ul>
      }
    >
      <CanvasStage
        ref={stageRef}
        width={480}
        height={420}
        bridgeOptions={{
          onPaint: () => {
            m.measure('keystroke', 'keystroke_to_paint_ms');
          },
        }}
      >
        <form
          style={{
            width: 448,
            background: '#fff',
            color: '#1a2230',
            borderRadius: 12,
            border: '1px solid #cdd6e0',
            padding: 16,
          }}
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="field">
            <label>Controlled text</label>
            <input
              value={form.text}
              onChange={set('text')}
              onKeyDown={onKeyDown}
              onCompositionStart={() => m.inc('compositionEvents')}
              onCompositionEnd={() => m.inc('compositionEvents')}
              placeholder="type here…"
            />
          </div>

          <div className="field">
            <label>Controlled textarea</label>
            <textarea
              rows={2}
              value={form.area}
              onChange={set('area')}
              onKeyDown={onKeyDown}
              placeholder="multi-line…"
            />
          </div>

          <div className="field">
            <label>Controlled select</label>
            <select value={form.select} onChange={set('select')}>
              <option value="react">React</option>
              <option value="vue">Vue</option>
              <option value="svelte">Svelte</option>
              <option value="solid">Solid</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 16, margin: '8px 0' }}>
            <label className="check" style={{ color: '#1a2230' }}>
              <input type="checkbox" checked={form.checked} onChange={set('checked')} />
              checkbox
            </label>
            {['a', 'b'].map((r) => (
              <label key={r} className="check" style={{ color: '#1a2230' }}>
                <input
                  type="radio"
                  name="radio"
                  value={r}
                  checked={form.radio === r}
                  onChange={set('radio')}
                />
                radio {r}
              </label>
            ))}
          </div>

          <div className="field">
            <label>Uncontrolled input (control / comparison)</label>
            <input defaultValue="" onKeyDown={onKeyDown} placeholder="uncontrolled…" />
          </div>

          <p style={{ fontSize: 13, color: '#5a6675', margin: '4px 0 0' }}>
            Selectable paragraph: the quick brown fox jumps over the lazy dog —
            drag to select, then copy.
          </p>
        </form>
      </CanvasStage>
    </TestLayout>
  );
}
