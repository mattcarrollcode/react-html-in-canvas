import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 6.5 — Element→texture upload perf.
// Measure the per-frame cost of uploading DOM content to a texture at various
// panel sizes and element counts. With the real API this would be
// texElementImage2D / HTMLTexture.needsUpdate; here we measure the CanvasTexture
// upload path as a baseline (labeled), which still captures how cost scales with
// texture size and count — the dominant factor is the GPU upload of W×H pixels ×N.
const HAS_HTML_TEXTURE = 'HTMLTexture' in THREE;

export default function Test_6_5_TexturePerf() {
  const m = useInstruments();
  const [size, setSize] = useState(256);
  const [count, setCount] = useState(4);

  useEffect(() => {
    m.set('panelSize', size);
    m.set('elements', count);
    m.set('mode', HAS_HTML_TEXTURE ? 'HTMLTexture' : 'fallback-baseline');
  }, [size, count, m]);

  return (
    <TestLayout
      id="6.5"
      planRef="6.5"
      priority="🟡"
      title="Element→texture upload perf"
      hypothesis="Per-frame element→texture upload cost scales with texture size and element count, and can dominate the frame budget."
      method="Upload N textures of S×S each frame; measure per-upload ms and FPS at S ∈ {128,256,512,1024}, N ∈ {1,4,16}."
      pass="Upload cost and FPS characterized across sizes/counts; small/few stays smooth."
      fail="FPS collapses at large S or high N (upload-bound); jank."
      pinnedMetrics={['panelSize', 'elements', 'uploadMs', 'fps', 'mode']}
      controls={
        <>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 40 }}>size</span>
            {[128, 256, 512, 1024].map((s) => (
              <button
                key={s}
                className="btn"
                onClick={() => setSize(s)}
                style={size === s ? { borderColor: 'var(--accent)' } : null}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 40 }}>count</span>
            {[1, 4, 16].map((n) => (
              <button
                key={n}
                className="btn"
                onClick={() => setCount(n)}
                style={count === n ? { borderColor: 'var(--accent)' } : null}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="muted">
            mode:{' '}
            <span className="badge bad">
              {HAS_HTML_TEXTURE ? 'HTMLTexture' : 'fallback-baseline (CanvasTexture)'}
            </span>
            . Measures GPU upload of {count}×{size}² px/frame.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Record <code>uploadMs</code> at 128/256/512/1024 (count=1).</li>
          <li>Record <code>fps</code> at count 1/4/16 (fixed size).</li>
          <li>Where does upload cost start to dominate the 16ms budget?</li>
        </ul>
      }
    >
      <div>
        <div className="stage-label">
          {count} × {size}² textures uploaded per frame
        </div>
        <div style={{ width: 480, height: 340, borderRadius: 8, overflow: 'hidden', border: '1px solid #3d4a5a' }}>
          <Canvas camera={{ position: [0, 0, 6] }}>
            <ambientLight intensity={0.9} />
            <directionalLight position={[2, 3, 4]} intensity={0.8} />
            <PerfScene size={size} count={count} />
          </Canvas>
        </div>
      </div>
    </TestLayout>
  );
}

function PerfScene({ size, count }) {
  const m = useInstruments();
  // Rebuild textures when size or count changes. Each gets its own canvas.
  const items = useMemo(() => {
    return Array.from({ length: count }, () => makeSizedTexture(size));
  }, [size, count]);

  // Dispose old textures on change to avoid GPU leaks.
  useEffect(() => {
    return () => items.forEach((it) => it.texture.dispose());
  }, [items]);

  const frames = useRef(0);
  const last = useRef(0);

  useFrame((state) => {
    // Time the uploads: touch each canvas and flag needsUpdate, then let three
    // upload on render. We approximate upload cost by timing the redraw+flag; the
    // real GPU upload is asynchronous but scales with the same W×H×N.
    const t0 = performance.now();
    for (const it of items) {
      it.redraw(state.clock.elapsedTime);
      it.texture.needsUpdate = true;
    }
    const dt = performance.now() - t0;
    m.set('uploadMs', Math.round(dt * 100) / 100);

    frames.current++;
    const t = state.clock.elapsedTime;
    if (t - last.current >= 0.5) {
      m.set('fps', Math.round(frames.current / (t - last.current)));
      frames.current = 0;
      last.current = t;
    }
  });

  // Lay the meshes out in a grid.
  const cols = Math.ceil(Math.sqrt(count));
  return (
    <>
      {items.map((it, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const spread = 1.6;
        const x = (col - (cols - 1) / 2) * spread;
        const y = (row - (Math.ceil(count / cols) - 1) / 2) * spread;
        return (
          <mesh key={i} position={[x, y, 0]}>
            <planeGeometry args={[1.4, 1.4]} />
            <meshBasicMaterial map={it.texture} />
          </mesh>
        );
      })}
    </>
  );
}

// A texture of S×S with cheap animated content, plus a redraw(t) fn.
function makeSizedTexture(S) {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const texture = new THREE.CanvasTexture(canvas);
  const redraw = (t) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const hue = (t * 40) % 360;
    ctx.fillStyle = `hsl(${hue} 60% 20%)`;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = `hsl(${(hue + 120) % 360} 70% 60%)`;
    const r = (S / 4) * (1 + Math.sin(t * 2)) * 0.5 + 8;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `${Math.max(12, S / 12)}px monospace`;
    ctx.fillText(`${S}px`, S / 2, S / 2 + 4);
  };
  redraw(0);
  return { texture, redraw };
}
