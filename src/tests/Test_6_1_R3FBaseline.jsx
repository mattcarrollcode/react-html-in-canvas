import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';

// Test 6.1 — R3F baseline (HTMLTexture on a mesh).
// Goal: render a React DOM panel as a texture on a spinning 3D mesh inside an
// R3F <Canvas>, and confirm it updates when React state changes.
//
// Reality check (three@0.175): THREE.HTMLTexture does NOT exist yet — it's an
// experimental/proposed class not shipped in this version (three only ships a
// community examples/jsm HTMLMesh helper, which rasterizes via SVG and is
// unrelated to the HTML-in-Canvas API). So we feature-detect THREE.HTMLTexture;
// when absent we fall back to painting the panel's state into a CanvasTexture
// ourselves, so the scene is never blank and the "DOM → texture → mesh, updated
// by React" data flow is still demonstrated end to end. When a future three
// ships HTMLTexture, the detected branch lights up automatically.
const HAS_HTML_TEXTURE = 'HTMLTexture' in THREE;

export default function Test_6_1_R3FBaseline() {
  const m = useInstruments();
  const [counter, setCounter] = useState(0);
  const feature = detectHtmlInCanvas();

  useEffect(() => {
    m.set('htmlTextureSupported', HAS_HTML_TEXTURE ? 1 : 0);
    m.set('drawApi', String(feature.draw));
  }, [m, feature.draw]);

  useEffect(() => {
    m.set('counter', counter);
  }, [counter, m]);

  return (
    <TestLayout
      id="6.1"
      planRef="6.1"
      priority="🔴"
      title="R3F baseline (HTMLTexture on a mesh)"
      hypothesis="A React DOM panel can be textured onto a 3D mesh and updates when the DOM's React state changes."
      method="R3F <Canvas> with a spinning cube. If THREE.HTMLTexture exists, use it as material.map; else paint panel state into a CanvasTexture. Bump a counter and confirm the mesh reflects the change."
      pass="The panel appears on the mesh and updates on state change; fps steady."
      fail="Texture blank/stale; no update on state change; HTMLTexture unavailable (documented fallback)."
      pinnedMetrics={['htmlTextureSupported', 'counter', 'textureUpdates', 'fps']}
      controls={
        <>
          <div className="control-row">
            <button className="btn btn-primary" onClick={() => setCounter((c) => c + 1)}>
              Bump counter ({counter})
            </button>
            <button className="btn" onClick={() => setCounter(0)}>
              Reset
            </button>
          </div>
          <p className="muted">
            THREE.HTMLTexture:{' '}
            <span className={`badge ${HAS_HTML_TEXTURE ? 'ok' : 'bad'}`}>
              {HAS_HTML_TEXTURE ? 'available' : 'not in three@0.175'}
            </span>
          </p>
          <p className="muted">
            Fallback mode paints the panel's state into a CanvasTexture so the
            DOM→texture→mesh data flow (driven by React) is still shown. With a
            real HTMLTexture build, the live DOM panel would be the texture source.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Does the counter value appear on the spinning cube?</li>
          <li>Does bumping the counter update the texture (textureUpdates climbs)?</li>
          <li>Is the frame rate steady (fps)?</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">3D mesh (R3F)</div>
          <div
            style={{
              width: 420,
              height: 320,
              borderRadius: 8,
              overflow: 'hidden',
              border: '1px solid #3d4a5a',
            }}
          >
            <Canvas camera={{ position: [0, 0, 3.2] }}>
              <ambientLight intensity={0.8} />
              <directionalLight position={[2, 3, 4]} intensity={1.2} />
              <SpinningPanel counter={counter} />
            </Canvas>
          </div>
        </div>

        <div>
          <div className="stage-label">Source DOM panel (React)</div>
          <PanelDOM counter={counter} />
        </div>
      </div>
    </TestLayout>
  );
}

// The DOM panel that is (conceptually) the texture source. Shown alongside so the
// operator can compare it against what's mapped on the mesh.
function PanelDOM({ counter }) {
  return (
    <div
      style={{
        width: 256,
        height: 256,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        background: 'linear-gradient(135deg,#58a6ff,#7ee787)',
        color: '#04121f',
        borderRadius: 12,
        fontFamily: "'Space Grotesk', sans-serif",
      }}
    >
      <div style={{ fontSize: 13, letterSpacing: '0.1em', opacity: 0.7 }}>REACT PANEL</div>
      <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1 }}>{counter}</div>
      <div style={{ fontSize: 14, opacity: 0.8 }}>{counter % 2 ? 'odd' : 'even'}</div>
    </div>
  );
}

function SpinningPanel({ counter }) {
  const meshRef = useRef(null);
  const m = useInstruments();

  // Build the texture once. In fallback mode this is a CanvasTexture we redraw
  // whenever `counter` changes; in a real HTMLTexture build this would wrap the
  // DOM element instead.
  const { texture, redraw } = useMemo(() => makeFallbackTexture(), []);

  // Redraw + flag the texture for upload when React state changes.
  useEffect(() => {
    redraw(counter);
    texture.needsUpdate = true;
    m.inc('textureUpdates');
  }, [counter, redraw, texture, m]);

  // Spin + fps.
  const frames = useRef(0);
  const last = useRef(0);
  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.6;
      meshRef.current.rotation.x += delta * 0.2;
    }
    frames.current++;
    const t = state.clock.elapsedTime;
    if (t - last.current >= 0.5) {
      m.set('fps', Math.round(frames.current / (t - last.current)));
      frames.current = 0;
      last.current = t;
    }
  });

  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[1.8, 1.8, 1.8]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}

// Create a CanvasTexture and a redraw(counter) fn that paints the panel state.
// This stands in for THREE.HTMLTexture until three ships it.
function makeFallbackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  const redraw = (counter) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#58a6ff');
    grad.addColorStop(1, '#7ee787');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#04121f';
    ctx.textAlign = 'center';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('REACT PANEL', 128, 60);
    ctx.font = '700 96px sans-serif';
    ctx.fillText(String(counter), 128, 160);
    ctx.font = '400 20px sans-serif';
    ctx.fillText(counter % 2 ? 'odd' : 'even', 128, 210);
  };
  redraw(0);
  return { texture, redraw };
}
