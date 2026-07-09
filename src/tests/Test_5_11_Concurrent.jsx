import { Suspense, useEffect, useRef, useState, useTransition } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.11 — Concurrent React features.
// useTransition, automatic batching, and Suspense swaps must repaint correctly
// with no tearing (painted pixels lagging committed DOM). We filter a large list
// via a transition (keeping the input responsive), fire a batch of setStates in
// one handler (should yield one commit/paint), and swap a Suspense boundary.
const BIG_LIST = Array.from({ length: 2000 }, (_, i) => `item ${i} · ${(i * 7919) % 9973}`);

export default function Test_5_11_Concurrent() {
  const m = useInstruments();
  const [query, setQuery] = useState('');
  const [deferredQuery, setDeferredQuery] = useState('');
  const [isPending, startTransition] = useTransition();
  const [suspendKey, setSuspendKey] = useState(0);
  const commitBefore = useRef(0);

  useEffect(() => {
    m.set('isPending', isPending ? 1 : 0);
  }, [isPending, m]);

  const onType = (e) => {
    const v = e.target.value;
    setQuery(v); // urgent: keep the input responsive
    startTransition(() => setDeferredQuery(v)); // non-urgent: filter the list
  };

  // Fire many setStates in one handler; automatic batching should collapse them
  // into a single commit (and thus one paint).
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [c, setC] = useState(0);
  const fireBatch = () => {
    commitBefore.current = m.get('commit') || 0;
    setA((x) => x + 1);
    setB((x) => x + 1);
    setC((x) => x + 1);
    m.inc('batchedSetStates', 3);
    // Measure how many commits the batch produced (checked next paint).
    queueMicrotask(() => {
      const after = m.get('commit') || 0;
      m.set('commitsPerBatch', after - commitBefore.current);
    });
  };

  const filtered = deferredQuery
    ? BIG_LIST.filter((s) => s.includes(deferredQuery))
    : BIG_LIST;

  useEffect(() => {
    m.set('filterMatches', filtered.length);
  }, [filtered.length, m]);

  return (
    <TestLayout
      id="5.11"
      planRef="5.11"
      priority="🟠"
      title="Concurrent React features"
      hypothesis="useTransition, automatic batching, and Suspense swaps repaint correctly without tearing between committed DOM and painted pixels."
      method="Filter a 2000-item list via useTransition (input stays responsive); fire 3 setStates in one handler (batching → one commit); swap a Suspense boundary. Compare commit vs paint counts."
      pass="Pending states paint; batch yields one commit/paint; no tearing on swap."
      fail="Painted pixels lag committed state (tearing); missed intermediate paints; fallback not drawn."
      pinnedMetrics={['isPending', 'filterMatches', 'commitsPerBatch', 'commit', 'paint']}
      controls={
        <>
          <div className="field">
            <label>Filter (transition-driven)</label>
            <input value={query} onChange={onType} placeholder="type to filter 2000 rows…" />
          </div>
          <div className="control-row">
            <button className="btn" onClick={fireBatch}>
              Fire 3 setStates (batch)
            </button>
            <button className="btn" onClick={() => setSuspendKey((k) => k + 1)}>
              Re-suspend
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
            a={a} b={b} c={c} · pending={String(isPending)}
          </div>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Type fast: does the input stay responsive while the list lags?</li>
          <li>Does the pending state paint (dimmed list)?</li>
          <li>Is <code>commitsPerBatch</code> == 1 for the 3-setState batch?</li>
          <li>On re-suspend, does the fallback draw then swap cleanly (no tear)?</li>
        </ul>
      }
    >
      <CanvasStage width={480} height={380}>
        <div style={{ width: 448, background: '#fff', color: '#1a2230', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12, color: '#5a6675', marginBottom: 6 }}>
            {filtered.length} matches {isPending ? '· updating…' : ''}
          </div>
          <div
            style={{
              height: 150,
              overflow: 'auto',
              border: '1px solid #cdd6e0',
              borderRadius: 8,
              opacity: isPending ? 0.5 : 1,
              transition: 'opacity 120ms',
            }}
          >
            {filtered.slice(0, 60).map((s) => (
              <div key={s} style={{ padding: '3px 10px', fontSize: 13, borderBottom: '1px solid #eef' }}>
                {s}
              </div>
            ))}
          </div>

          <div style={{ marginTop: 12, fontSize: 12, color: '#5a6675' }}>
            Suspense swap:
          </div>
          <Suspense fallback={<div style={{ padding: 8, background: '#eef' }}>⏳ fallback</div>}>
            <SuspendSwap swapKey={suspendKey} />
          </Suspense>
        </div>
      </CanvasStage>
    </TestLayout>
  );
}

const swapCache = new Map();
function SuspendSwap({ swapKey }) {
  if (!swapCache.has(swapKey)) {
    let resolve;
    const p = new Promise((r) => (resolve = r));
    const entry = { done: false, p };
    setTimeout(() => {
      entry.done = true;
      resolve();
    }, 700);
    swapCache.set(swapKey, entry);
  }
  const entry = swapCache.get(swapKey);
  if (!entry.done) throw entry.p;
  return (
    <div style={{ padding: 8, background: '#e6ffe9', borderRadius: 6, fontSize: 13 }}>
      ✅ resolved content #{swapKey}
    </div>
  );
}
