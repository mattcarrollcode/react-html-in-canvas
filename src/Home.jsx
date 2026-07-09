import { TESTS } from './registry.js';
import { navigate } from './router.js';

// Home — overview page: what this harness is, how to run it, the environment
// status, and a jump list. Kept intentionally information-dense; it doubles as
// the operator's checklist.
export function Home({ feature }) {
  const strict = window.__RHIC_STRICT__;
  return (
    <div className="home">
      <h1>React × HTML-in-Canvas — Test Harness</h1>
      <p className="lede">
        Probing how React behaves when its rendered DOM is drawn into a{' '}
        <code>&lt;canvas&gt;</code> via Chrome's{' '}
        <a
          href="https://developer.chrome.com/blog/html-in-canvas-origin-trial"
          target="_blank"
          rel="noreferrer"
        >
          HTML-in-Canvas origin trial
        </a>
        . Each test isolates one collision between the API's imperative paint
        loop and React's ownership of the DOM, style, timing, and events.
      </p>

      <div className="home-grid">
        <section className="card">
          <h2>Environment</h2>
          <table className="kv">
            <tbody>
              <tr>
                <td>API detected</td>
                <td>
                  <b>{feature.supported ? 'YES' : 'NO (DOM fallback)'}</b>
                </td>
              </tr>
              <tr>
                <td>draw method</td>
                <td>
                  <code>{String(feature.draw)}</code>
                </td>
              </tr>
              <tr>
                <td>requestPaint</td>
                <td>
                  <code>{String(feature.requestPaint)}</code>
                </td>
              </tr>
              <tr>
                <td>onpaint event</td>
                <td>
                  <code>{String(feature.onpaint)}</code>
                </td>
              </tr>
              <tr>
                <td>layoutsubtree</td>
                <td>
                  <code>{String(feature.layoutsubtree)}</code>
                </td>
              </tr>
              <tr>
                <td>getElementTransform</td>
                <td>
                  <code>{String(feature.getElementTransform)}</code>
                </td>
              </tr>
              <tr>
                <td>WebGL upload</td>
                <td>
                  <code>{String(feature.webgl)}</code>
                </td>
              </tr>
              <tr>
                <td>WebGPU present</td>
                <td>
                  <code>{String(feature.webgpu)}</code>
                </td>
              </tr>
              <tr>
                <td>StrictMode</td>
                <td>
                  <code>{String(strict)}</code>{' '}
                  <a href={`?strict=${strict ? '0' : '1'}`}>toggle</a>
                </td>
              </tr>
              <tr>
                <td>devicePixelRatio</td>
                <td>
                  <code>{window.devicePixelRatio}</code>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="card">
          <h2>How to run</h2>
          <ol className="run-steps">
            <li>
              Install <b>Chrome Canary ≥ 149</b>.
            </li>
            <li>
              Enable{' '}
              <code>chrome://flags/#canvas-draw-element</code> → relaunch.
            </li>
            <li>
              Open this harness in Canary. The banner turns green when the API is
              detected.
            </li>
            <li>
              Keep <b>stable Chrome</b> open on the same URL as the DOM-only
              control.
            </li>
            <li>
              Work through tests top-to-bottom; record findings in{' '}
              <code>docs/RESULTS.md</code>.
            </li>
          </ol>
          <p className="muted">
            Without the flag the harness still runs in a graceful{' '}
            <b>DOM fallback</b> so pages are navigable and comparable.
          </p>
        </section>
      </div>

      <section className="card">
        <h2>All tests ({TESTS.length})</h2>
        <div className="home-tests">
          {TESTS.map((t) => (
            <button
              key={t.slug}
              className="home-test"
              onClick={() => navigate(`t/${t.slug}`)}
            >
              <span className="nav-pri">{t.priority}</span>
              <span className="nav-id">{t.id}</span>
              <span className="nav-name">{t.title}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
