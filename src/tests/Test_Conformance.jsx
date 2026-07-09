import { useCallback, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { runChecks, summarize } from '../conformance/assert.js';
import { chromeChecks } from '../conformance/chromeChecks.js';
import { reactChecks } from '../conformance/reactChecks.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';

// Conformance page — runs the assertion-based suites (oracle checks) and shows a
// pass/fail table. Unlike the interactive test pages, a FAILURE here is a real
// defect attributable to Chrome or React (per each check's `suspect`). The
// automated runner also invokes these headlessly via window.__RHIC_CONFORMANCE__.
export default function Test_Conformance() {
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const feature = detectHtmlInCanvas();

  const run = useCallback(async () => {
    setRunning(true);
    // Allow skipping specific checks via ?skip=C8,C3 — used by the automated
    // runner to retry the suite without a check that crashed the renderer, so the
    // remaining checks still produce results.
    const params = new URLSearchParams(location.search);
    const skip = new Set((params.get('skip') || '').split(',').map((s) => s.trim()).filter(Boolean));
    const chromeToRun = chromeChecks.filter((c) => !skip.has(c.id));
    const reactToRun = reactChecks.filter((c) => !skip.has(c.id));
    const chrome = await runChecks(chromeToRun, {});
    const react = await runChecks(reactToRun, {});
    // Represent skipped-by-request checks so the report shows why they're absent.
    const skipped = [...chromeChecks, ...reactChecks]
      .filter((c) => skip.has(c.id))
      .map((c) => ({ id: c.id, description: c.description, suspect: c.suspect, status: 'skip', detail: 'skipped by ?skip= (crash-isolation)' }));
    const all = [...chrome, ...react, ...skipped];
    const out = { results: all, summary: summarize(all), skippedByRequest: [...skip] };
    setResults(out);
    // Expose for the automated runner.
    window.__RHIC_CONFORMANCE__ = out;
    setRunning(false);
  }, []);

  return (
    <TestLayout
      id="conformance"
      planRef="conformance"
      priority="🔴"
      title="Conformance suite (Chrome + React oracles)"
      hypothesis="Assertion-based checks with known-correct oracles. A failure is a real defect: 'chrome' failures implicate the HTML-in-Canvas implementation; 'react' failures implicate React's invariants under the paint bridge."
      method="Run chromeChecks (pixel/geometry/hit-test/paint/security oracles) + reactChecks (batching/effects/StrictMode/controlled/reconciliation). Each check skips cleanly if its prerequisite API is absent."
      pass="All non-skipped checks pass."
      fail="Any check fails → see its suspect (chrome/react) and detail; that's a filable finding."
      pinnedMetrics={[]}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={run} disabled={running}>
              {running ? 'Running…' : 'Run conformance suite'}
            </button>
          </div>
          {results && (
            <div style={{ fontSize: 13, marginTop: 8 }}>
              <div>
                <span className="badge ok">{results.summary.pass} pass</span>{' '}
                <span className="badge bad">{results.summary.fail} fail</span>{' '}
                <span className="badge">{results.summary.skip} skip</span>{' '}
                {results.summary.error ? (
                  <span className="badge bad">{results.summary.error} error</span>
                ) : null}
              </div>
              {results.summary.failByChrome.length > 0 && (
                <div style={{ marginTop: 6, color: 'var(--danger)' }}>
                  Chrome: {results.summary.failByChrome.join(', ')}
                </div>
              )}
              {results.summary.failByReact.length > 0 && (
                <div style={{ color: 'var(--danger)' }}>
                  React: {results.summary.failByReact.join(', ')}
                </div>
              )}
            </div>
          )}
          <p className="muted" style={{ marginTop: 8 }}>
            API: <code>{feature.supported ? 'active' : 'absent (chrome checks skip)'}</code>.
            Runs outside StrictMode for clean commit/effect counts.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Green banner + API active = chrome checks actually exercise the API.</li>
          <li>Any <b>chrome</b> failure = candidate Chrome bug (verify vs spec).</li>
          <li>Any <b>react</b> failure = candidate React bug under the bridge.</li>
          <li>Skips are expected when a sub-API (capture, changedElements) is absent.</li>
        </ul>
      }
    >
      <div style={{ maxWidth: 760 }}>
        {!results && (
          <div style={{ padding: 40, color: 'var(--text-dim)' }}>
            Click <b>Run conformance suite</b> to execute {chromeChecks.length}{' '}
            Chrome checks + {reactChecks.length} React checks.
          </div>
        )}
        {results && <ResultsTable results={results.results} />}
      </div>
    </TestLayout>
  );
}

function ResultsTable({ results }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ textAlign: 'left', color: 'var(--text-faint)' }}>
          <th style={{ padding: '6px 8px' }}>ID</th>
          <th style={{ padding: '6px 8px' }}>Suspect</th>
          <th style={{ padding: '6px 8px' }}>Status</th>
          <th style={{ padding: '6px 8px' }}>Check / detail</th>
        </tr>
      </thead>
      <tbody>
        {results.map((r) => (
          <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
            <td style={{ padding: '6px 8px', fontFamily: 'var(--mono)' }}>{r.id}</td>
            <td style={{ padding: '6px 8px' }}>{r.suspect}</td>
            <td style={{ padding: '6px 8px' }}>
              <StatusBadge status={r.status} />
            </td>
            <td style={{ padding: '6px 8px' }}>
              <div>{r.description}</div>
              {r.detail && (
                <div style={{ color: 'var(--text-faint)', fontSize: 11, marginTop: 2 }}>
                  {r.detail}
                  {r.expected !== undefined &&
                    ` (expected ${JSON.stringify(r.expected)}, got ${JSON.stringify(r.actual)})`}
                </div>
              )}
              {r.notes && r.notes.length > 0 && (
                <div style={{ color: 'var(--text-faint)', fontSize: 11, marginTop: 2, fontFamily: 'var(--mono)' }}>
                  {r.notes.join(' · ')}
                </div>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StatusBadge({ status }) {
  const map = {
    pass: { cls: 'ok', txt: 'PASS' },
    fail: { cls: 'bad', txt: 'FAIL' },
    error: { cls: 'bad', txt: 'ERROR' },
    skip: { cls: '', txt: 'skip' },
  };
  const s = map[status] || map.skip;
  return <span className={`badge ${s.cls}`}>{s.txt}</span>;
}
