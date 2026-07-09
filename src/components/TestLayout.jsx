import { Instruments } from './Instruments.jsx';

// TestLayout — consistent shell for every test page. Renders a header (id,
// title, priority, hypothesis), a two-column body (stage area + side panel with
// controls, instruments, and observation notes), and a footer with the
// method/pass/fail crib from the plan so the operator knows what to look for.
//
// Props:
//   id, title, priority ('🔴'|'🟠'|'🟡'), planRef (e.g. '5.1')
//   hypothesis, method, pass, fail   short strings from the plan
//   controls                         React node: buttons/toggles for the test
//   children                         the stage area (usually a <CanvasStage>)
//   notes                            React node: what to record / observe
//   pinnedMetrics                    string[] of instrument keys to show first
export function TestLayout({
  id,
  title,
  priority = '🟡',
  planRef,
  hypothesis,
  method,
  pass,
  fail,
  controls,
  children,
  notes,
  pinnedMetrics = ['paint', 'commit'],
}) {
  return (
    <div className="test-page">
      <header className="test-header">
        <div className="test-title-row">
          <span className="test-priority" title="priority">
            {priority}
          </span>
          <h1>{title}</h1>
          <span className="test-planref">plan §{planRef}</span>
        </div>
        {hypothesis && (
          <p className="test-hypothesis">
            <strong>Hypothesis:</strong> {hypothesis}
          </p>
        )}
      </header>

      <div className="test-body">
        <section className="test-stage-area">{children}</section>

        <aside className="test-side">
          {controls && (
            <div className="panel">
              <div className="panel-head">Controls</div>
              <div className="panel-body">{controls}</div>
            </div>
          )}

          <div className="panel">
            <div className="panel-head">Live metrics</div>
            <div className="panel-body">
              <Instruments pinned={pinnedMetrics} />
            </div>
          </div>

          {notes && (
            <div className="panel">
              <div className="panel-head">Observe / record</div>
              <div className="panel-body">{notes}</div>
            </div>
          )}
        </aside>
      </div>

      <footer className="test-footer">
        {method && (
          <div>
            <strong>Method:</strong> {method}
          </div>
        )}
        {pass && (
          <div className="pass-line">
            <strong>✅ Pass:</strong> {pass}
          </div>
        )}
        {fail && (
          <div className="fail-line">
            <strong>❌ Failure signals:</strong> {fail}
          </div>
        )}
      </footer>
    </div>
  );
}
