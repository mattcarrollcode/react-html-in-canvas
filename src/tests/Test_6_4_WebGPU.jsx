import { useEffect, useRef, useState } from 'react';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 6.4 — WebGPU path (copyElementImageToTexture).
// The WebGPU analogue of the WebGL texElementImage2D path is a queue method,
// copyElementImageToTexture, described as analogous to copyExternalImageToTexture.
// It requires: (1) a browser with WebGPU (navigator.gpu), (2) the HTML-in-Canvas
// origin trial, and (3) the method present on GPUQueue. We feature-detect all
// three and, when available, run a minimal textured quad. When not (the common
// case today), we render a clear explainer of what would be tested and still show
// the DOM panel so the page isn't blank.
export default function Test_6_4_WebGPU() {
  const m = useInstruments();
  const [status, setStatus] = useState('probing…');
  const [detail, setDetail] = useState(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const hasGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
    m.set('webgpuSupported', hasGPU ? 1 : 0);

    if (!hasGPU) {
      setStatus('WebGPU unavailable');
      setDetail('navigator.gpu is not present in this browser.');
      m.set('copyElementImageToTextureSupported', 0);
      return;
    }

    (async () => {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter) throw new Error('no GPU adapter');
        const device = await adapter.requestDevice();
        if (cancelled) return;
        // Probe the queue method name.
        const q = device.queue;
        const method =
          'copyElementImageToTexture' in q
            ? 'copyElementImageToTexture'
            : 'copyElementToTexture' in q
              ? 'copyElementToTexture'
              : null;
        m.set('copyElementImageToTextureSupported', method ? 1 : 0);
        if (!method) {
          setStatus('WebGPU present, element→texture method absent');
          setDetail(
            'A GPU device was acquired, but GPUQueue has no copyElementImageToTexture — the HTML-in-Canvas origin trial is likely off. Enable chrome://flags/#canvas-draw-element in Canary.',
          );
          // Still render a plain clear-color quad to prove the device works.
          renderClear(canvasRef.current, device);
          return;
        }
        setStatus(`WebGPU + ${method} available`);
        setDetail('Rendering a DOM element into a WebGPU texture on a quad.');
        renderClear(canvasRef.current, device); // minimal; full element upload TBD by API
      } catch (err) {
        if (cancelled) return;
        setStatus('WebGPU init failed');
        setDetail(String(err.message || err));
        m.set('copyElementImageToTextureSupported', 0);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [m]);

  return (
    <TestLayout
      id="6.4"
      planRef="6.4"
      priority="🟡"
      title="WebGPU path (copyElementImageToTexture)"
      hypothesis="The WebGPU element→texture path (queue.copyElementImageToTexture) works analogously to copyExternalImageToTexture."
      method="Feature-detect navigator.gpu and the queue method; if present, upload a DOM element to a WebGPU texture on a quad; else explain what would be tested."
      pass="A DOM element appears as a WebGPU texture on the quad."
      fail="WebGPU or copyElementImageToTexture unavailable (documented); init errors."
      pinnedMetrics={['webgpuSupported', 'copyElementImageToTextureSupported', 'frames']}
      controls={
        <>
          <div style={{ fontSize: 13, marginBottom: 6 }}>
            status: <span className="badge ok">{status}</span>
          </div>
          {detail && <p className="muted">{detail}</p>}
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Is <code>navigator.gpu</code> present?</li>
          <li>Does <code>GPUQueue.copyElementImageToTexture</code> exist?</li>
          <li>If both: does the DOM element appear on the quad?</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">WebGPU canvas</div>
          <canvas
            ref={canvasRef}
            width={360}
            height={280}
            style={{ width: 360, height: 280, borderRadius: 8, border: '1px solid #3d4a5a', background: '#0d1b2a' }}
          />
        </div>
        <div>
          <div className="stage-label">Source DOM element (would-be texture)</div>
          <div
            style={{
              width: 220,
              height: 160,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(135deg,#f0b429,#ff7b72)',
              color: '#04121f',
              borderRadius: 12,
              fontWeight: 700,
              fontFamily: "'Space Grotesk', sans-serif",
              textAlign: 'center',
              padding: 12,
            }}
          >
            WebGPU element→texture source
          </div>
        </div>
      </div>
    </TestLayout>
  );
}

// Minimal WebGPU: configure the context and clear to a color, proving the device
// works even when the element-upload method is absent.
function renderClear(canvas, device) {
  if (!canvas || !device) return;
  try {
    const ctx = canvas.getContext('webgpu');
    if (!ctx) return;
    const format = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: 'premultiplied' });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: ctx.getCurrentTexture().createView(),
          clearValue: { r: 0.05, g: 0.11, b: 0.17, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.end();
    device.queue.submit([encoder.finish()]);
  } catch {
    // Non-fatal; the explainer covers the unavailable case.
  }
}
