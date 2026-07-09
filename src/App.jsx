import { Suspense, lazy, useMemo } from 'react';
import { useHashRoute, navigate } from './router.js';
import { TESTS, findTest, groupedTests } from './registry.js';
import { detectHtmlInCanvas, featureSummary } from './lib/featureDetect.js';
import { Home } from './Home.jsx';

// App — shell with a left nav (grouped test list), a top status banner showing
// the detected API surface, and a routed content area that lazy-loads pages.
export default function App() {
  const route = useHashRoute();
  const feature = useMemo(() => detectHtmlInCanvas(), []);

  const [, slug] = route.split('/'); // 't/<slug>'
  const active = route.startsWith('t/') ? findTest(slug) : null;
  // Resolve the lazy component unconditionally (hook-safe); null when no page.
  const Page = useMemo(() => (active ? lazyPage(active) : null), [active]);

  return (
    <div className="app">
      <StatusBanner feature={feature} />
      <div className="app-main">
        <Nav route={route} />
        <main className="content">
          {route === '' || route === 'home' ? (
            <Home feature={feature} />
          ) : active ? (
            <Suspense fallback={<div className="loading">Loading test…</div>}>
              <Page />
            </Suspense>
          ) : (
            <div className="notfound">
              <h1>Not found</h1>
              <p>
                No test at <code>#/{route}</code>.
              </p>
              <button onClick={() => navigate('home')}>Go home</button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

// Cache lazy components per slug so navigation doesn't recreate them.
const pageCache = new Map();
function lazyPage(test) {
  if (!pageCache.has(test.slug)) {
    pageCache.set(test.slug, lazy(test.load));
  }
  return pageCache.get(test.slug);
}

function StatusBanner({ feature }) {
  return (
    <div className={`status-banner ${feature.supported ? 'ok' : 'warn'}`}>
      <span className="status-dot" />
      <span className="status-text">{featureSummary(feature)}</span>
      <span className="status-detail">
        draw=<code>{String(feature.draw)}</code> · requestPaint=
        <code>{String(feature.requestPaint)}</code> · onpaint=
        <code>{String(feature.onpaint)}</code> · layoutsubtree=
        <code>{String(feature.layoutsubtree)}</code> · webgl=
        <code>{String(feature.webgl)}</code> · webgpu=
        <code>{String(feature.webgpu)}</code>
      </span>
    </div>
  );
}

function Nav({ route }) {
  const groups = useMemo(() => groupedTests(), []);
  return (
    <nav className="nav">
      <a
        className={`nav-home ${route === '' || route === 'home' ? 'active' : ''}`}
        href="#/home"
      >
        ⌂ Overview
      </a>
      {groups.map(([group, tests]) => (
        <div key={group} className="nav-group">
          <div className="nav-group-title">{group}</div>
          {tests.map((t) => {
            const isActive = route === `t/${t.slug}`;
            return (
              <a
                key={t.slug}
                className={`nav-item ${isActive ? 'active' : ''}`}
                href={`#/t/${t.slug}`}
              >
                <span className="nav-pri">{t.priority}</span>
                <span className="nav-id">{t.id}</span>
                <span className="nav-name">{t.title}</span>
              </a>
            );
          })}
        </div>
      ))}
      <div className="nav-footer">{TESTS.length} tests</div>
    </nav>
  );
}
