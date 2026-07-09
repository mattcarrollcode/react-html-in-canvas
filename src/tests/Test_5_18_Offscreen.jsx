import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';
import {
  captureElement,
  drawElementIntoCanvas,
  requestCanvasPaint,
} from '../lib/canvasDraw.js';

// Test 5.18 — OffscreenCanvas / worker capture.
// captureElementImage() snapshots a subtree into a transferable ElementImage for
// worker/OffscreenCanvas use. Key property: the snapshot is STATIC — after
// capture, mutating the source does not update the snapshot. We capture a live
// React card, draw the snapshot into a second canvas, then bump the source to
// show the snapshot is frozen. Worker transfer is described but a same-thread
// snapshot→redraw demonstrates the semantics.
export default function Test_5_18_Offscreen() {
  const feature = detectHtmlInCanvas();
  const m = useInstruments();
  const liveStageRef = useRef(null);
  const snapCanvasRef = useRef(null);
  const [sourceCount, setSourceCount] = useState(0);
  const [snapAt, setSnapAt] = useState(null); // source count when snapshot taken

  m.set('captureSupported', feature.capture ? 1 : 0);

  const takeSnapshot = () => {
    const snapCanvas = snapCanvasRef.current;
    const liveEl = liveStageRef.current?.element;
    if (!snapCanvas || !liveEl) return;
    const ctx = snapCanvas.getContext('2d');
    if (!ctx) return;
    ctx.reset?.();

    if (feature.capture) {
      // Preferred path: capture an ElementImage, then draw it as a source.
      const img = captureElement(ctx, liveEl);
      if (img) {
        drawElementIntoCanvas(ctx, img, 10, 10);
      } else if (feature.draw) {
        // Some builds may let you draw the element directly.
        drawElementIntoCanvas(ctx, liveEl, 10, 10);
      }
    }
    m.inc('snapshotCount');
    setSnapAt(sourceCount);
  };

  return (
    <TestLayout
      id="5.18"
      planRef="5.18"
      priority="🟡"
      title="OffscreenCanvas / worker capture"
      hypothesis="captureElementImage snapshots a React subtree into a static, transferable image — no live interactivity; stale after source changes."
      method="Render a live React card; Capture it into an ElementImage and draw into a second canvas; then bump the source counter to show the snapshot is frozen."
      pass="Snapshot renders into the second canvas; remains static as the source changes (as expected)."
      fail="captureElementImage unsupported (fallback shown); snapshot blank; unexpected liveness."
      pinnedMetrics={['captureSupported', 'snapshotCount', 'sourceCounter', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={takeSnapshot}>
              Capture snapshot
            </button>
            <button
              className="btn"
              onClick={() => {
                setSourceCount((c) => c + 1);
                m.set('sourceCounter', sourceCount + 1);
              }}
            >
              Bump source ({sourceCount})
            </button>
          </div>
          {!feature.capture && (
            <p className="muted">
              <code>captureElementImage</code> not detected — the source card
              still renders, but snapshotting is unavailable in this browser.
            </p>
          )}
          {snapAt != null && (
            <p className="muted">
              Snapshot taken at source = <b>{snapAt}</b>. Current source ={' '}
              <b>{sourceCount}</b>. If they differ but the snapshot image is
              unchanged, staleness is confirmed (expected).
            </p>
          )}
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Capture, then bump the source — does the snapshot stay frozen?</li>
          <li>Is the snapshot a faithful image of the card at capture time?</li>
          <li>
            Worker transfer: an ElementImage is transferable to a Worker with an
            OffscreenCanvas; here we demonstrate same-thread snapshot→redraw.
          </li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">Live source (React, drawn)</div>
          <CanvasStage ref={liveStageRef} width={300} height={200}>
            <div
              style={{
                width: 268,
                height: 168,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg,#58a6ff,#7ee787)',
                color: '#04121f',
                borderRadius: 12,
                fontFamily: "'Space Grotesk', sans-serif",
              }}
            >
              <div style={{ fontSize: 12, opacity: 0.7 }}>LIVE SOURCE</div>
              <div style={{ fontSize: 56, fontWeight: 700 }}>{sourceCount}</div>
            </div>
          </CanvasStage>
        </div>

        <div>
          <div className="stage-label">Snapshot (static ElementImage)</div>
          <SnapshotCanvas ref={snapCanvasRef} supported={feature.supported} />
        </div>
      </div>
    </TestLayout>
  );
}

// A plain canvas we draw the captured snapshot into. Kick one paint so it's ready
// under the API; otherwise it just sits empty until a capture.
const SnapshotCanvas = forwardRef(function SnapshotCanvas({ supported }, ref) {
  const localRef = useRef(null);
  useLayoutEffect(() => {
    const c = localRef.current;
    if (c) requestCanvasPaint(c);
  }, []);
  return (
    <div className="stage-wrap">
      <canvas
        ref={(node) => {
          localRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        width={300}
        height={200}
        style={{ width: 300, height: 200, display: 'block' }}
      />
      {!supported && (
        <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 6 }}>
          (API absent — snapshot demo requires HTML-in-Canvas)
        </div>
      )}
    </div>
  );
});
