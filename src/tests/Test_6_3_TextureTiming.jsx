import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 6.3 — Texture update timing.
// Three independent clocks can drive the DOM→texture upload:
//   (a) every frame in useFrame (R3F render loop),
//   (b) only on React commit (an effect),
//   (c) only on the HTML-in-Canvas `paint` event.
// Whichever you pick determines staleness/tearing between the animated DOM
// content and what the mesh shows. We animate a moving "clock" value in the panel
// and let the operator switch strategies to compare. (Without the real API,
// strategy (c) is simulated by the fallback CanvasTexture redraw; the point is the
// timing relationship, which holds regardless.)
export default function Test_6_3_TextureTiming() {
  const m = useInstruments();
  const [strategy, setStrategy] = useState('frame'); // 'frame' | 'commit' | 'paint'
  const [domValue, setDomValue] = useState(0);

  // Drive the DOM content with a rAF→setState loop so it changes ~every frame;
  // this is the "commit" clock. The 3D texture may or may not track it depending
  // on the chosen strategy.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setDomValue((v) => (v + 1) % 100000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    m.set('strategy', strategy);
  }, [strategy, m]);

  return (
    <TestLayout
      id="6.3"
      planRef="6.3"
      priority="🟠"
      title="Texture update timing"
      hypothesis="The texture-update driver (useFrame vs React commit vs paint event) determines staleness/tearing between animated DOM content and the mesh."
      method="Animate a value in the panel; switch the update strategy; compare frames/commits/textureUploads and visible staleness."
      pass="A strategy exists that keeps the mesh in sync with the DOM without excess uploads."
      fail="Per-strategy tearing/staleness; upload count decoupled from what's visible."
      pinnedMetrics={['strategy', 'frames', 'commits', 'textureUploads', 'fps']}
      controls={
        <>
          <div className="control-row">
            {['frame', 'commit', 'paint'].map((s) => (
              <button
                key={s}
                className="btn"
                onClick={() => setStrategy(s)}
                style={strategy === s ? { borderColor: 'var(--accent)' } : null}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="muted">
            <b>frame</b>: upload every render (smoothest, most uploads).{' '}
            <b>commit</b>: upload when React state changes.{' '}
            <b>paint</b>: upload on the canvas paint event (simulated in fallback).
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Which strategy keeps the mesh value matching the DOM value?</li>
          <li>Compare <code>textureUploads</code> across strategies for the same motion.</li>
          <li>Any visible tearing/lag between the DOM panel and the mesh?</li>
        </ul>
      }
    >
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <div className="stage-label">Mesh (texture driven by: {strategy})</div>
          <div style={{ width: 380, height: 300, borderRadius: 8, overflow: 'hidden', border: '1px solid #3d4a5a' }}>
            <Canvas camera={{ position: [0, 0, 3] }}>
              <ambientLight intensity={0.9} />
              <TimingCube strategy={strategy} domValue={domValue} />
            </Canvas>
          </div>
        </div>
        <div>
          <div className="stage-label">DOM value (commit clock)</div>
          <div
            style={{
              width: 220,
              height: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#0d1b2a',
              color: '#7ee787',
              borderRadius: 12,
              fontFamily: "var(--mono)",
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            {domValue}
          </div>
        </div>
      </div>
    </TestLayout>
  );
}

function TimingCube({ strategy, domValue }) {
  const meshRef = useRef(null);
  const m = useInstruments();
  const { texture, redraw } = useMemo(() => makeValueTexture(), []);
  const frames = useRef(0);
  const commits = useRef(0);
  const last = useRef(0);
  const latestDom = useRef(domValue);
  latestDom.current = domValue;

  // Strategy (b) commit: upload whenever domValue changes (React effect).
  useEffect(() => {
    commits.current++;
    m.set('commits', commits.current);
    if (strategy === 'commit') {
      redraw(domValue);
      texture.needsUpdate = true;
      m.inc('textureUploads');
    }
  }, [domValue, strategy, redraw, texture, m]);

  // Strategy (a) frame + (c) paint (paint simulated per-frame here). Also spin.
  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.5;
      meshRef.current.rotation.x += delta * 0.15;
    }
    frames.current++;
    if (strategy === 'frame' || strategy === 'paint') {
      redraw(latestDom.current);
      texture.needsUpdate = true;
      m.inc('textureUploads');
    }
    const t = state.clock.elapsedTime;
    if (t - last.current >= 0.5) {
      m.set('fps', Math.round(frames.current / (t - last.current)));
      m.set('frames', frames.current);
      frames.current = 0;
      last.current = t;
    }
  });

  return (
    <mesh ref={meshRef}>
      <boxGeometry args={[1.6, 1.6, 1.6]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}

function makeValueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  const redraw = (value) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#7ee787';
    ctx.textAlign = 'center';
    ctx.font = '600 18px monospace';
    ctx.fillText('MESH TEXTURE', 128, 60);
    ctx.font = '700 56px monospace';
    ctx.fillText(String(value), 128, 150);
  };
  redraw(0);
  return { texture, redraw };
}
