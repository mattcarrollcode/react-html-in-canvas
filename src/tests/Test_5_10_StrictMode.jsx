import { useEffect } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.10 — StrictMode / dev vs prod.
// StrictMode double-invokes effects (mount→cleanup→mount) in dev to surface
// impure cleanup. If the paint bridge's effect cleanup is sloppy it can leak
// `paint` listeners or double requestPaint. This page reveals the balance:
// a module-level counter tracks net mounts; if cleanup is correct, net stays at
// the number of live instances regardless of StrictMode.
//
// Toggle StrictMode via the ?strict=0/1 links (the app root reads it at boot);
// window.__RHIC_STRICT__ holds the current value.

let liveMounts = 0; // module-level: survives re-render, reset on full reload

export default function Test_5_10_StrictMode() {
  const strict = window.__RHIC_STRICT__;
  return (
    <TestLayout
      id="5.10"
      planRef="5.10"
      priority="🟠"
      title="StrictMode / dev vs prod"
      hypothesis="StrictMode double-invoke (mount→cleanup→mount) doesn't break the paint bridge — no leaked listeners or doubled requestPaint."
      method="Mount instrumented effects and a CanvasStage; compare effectMount vs effectCleanup and net live mounts with StrictMode on vs off (toggle via query param). Watch the console for duplicate-listener warnings."
      pass="effectMount − effectCleanup == live instances; paint/commit ratios sane in both modes."
      fail="Net mounts grow (leak); paint fires N× per commit; cleanup gaps; console warnings."
      pinnedMetrics={['strictMode', 'effectMount', 'effectCleanup', 'netMounts', 'paint', 'commit']}
      controls={
        <>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            StrictMode is currently{' '}
            <span className={`badge ${strict ? 'ok' : 'bad'}`}>
              {String(strict)}
            </span>
          </div>
          <div className="control-row">
            <a className="btn" href="?strict=1">
              Reload with Strict ON
            </a>
            <a className="btn" href="?strict=0">
              Reload with Strict OFF
            </a>
          </div>
          <p className="muted">
            In dev with Strict ON, effectMount should be 2× effectCleanup+live at
            first mount (the double-invoke), but <b>netMounts</b> must settle to
            the number of live probes. A climbing netMounts = a leak.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Compare effectMount / effectCleanup with Strict on vs off.</li>
          <li>Does netMounts stay bounded (no leak)?</li>
          <li>Does paint count double per commit under Strict?</li>
          <li>Any “duplicate listener” or act() warnings in the console?</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <MountProbe />
        <CanvasStage width={420} height={140}>
          <div
            style={{
              width: 388,
              height: 108,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#0d1b2a',
              color: '#fff',
              borderRadius: 12,
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 12, opacity: 0.6 }}>DRAWN under StrictMode</div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>
                strict = {String(strict)}
              </div>
            </div>
          </div>
        </CanvasStage>
      </div>
    </TestLayout>
  );
}

// A probe whose effect increments a module counter on mount and decrements on
// cleanup, mirroring how the paint bridge adds/removes its listener.
function MountProbe() {
  const m = useInstruments();
  useEffect(() => {
    liveMounts += 1;
    m.inc('effectMount');
    m.set('netMounts', liveMounts);
    m.set('strictMode', window.__RHIC_STRICT__ ? 1 : 0);
    return () => {
      liveMounts -= 1;
      m.inc('effectCleanup');
      m.set('netMounts', liveMounts);
    };
  }, [m]);

  return (
    <div
      style={{
        padding: 12,
        border: '1px dashed var(--border-bright)',
        borderRadius: 8,
        fontSize: 13,
        color: 'var(--text-dim)',
      }}
    >
      Mount probe active. Net live mounts is tracked in{' '}
      <code>netMounts</code>. Under StrictMode you should see one extra
      mount+cleanup pair at startup, but net must not climb across navigations.
    </div>
  );
}
