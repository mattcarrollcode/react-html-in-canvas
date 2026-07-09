import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TestLayout } from '../components/TestLayout.jsx';
import { useInstruments } from '../lib/instrument.js';
import { detectHtmlInCanvas } from '../lib/featureDetect.js';

// Test 6.2 — 3D interaction round-trip.
// The hard problem: a DOM panel is drawn onto a 3D surface, but the real DOM
// element lives elsewhere (or is only a texture). To make its buttons clickable
// you must map a pointer hit on the mesh back to the DOM element under that point.
//
// Two possible strategies:
//   (A) getElementTransform(element, mvpMatrix): the HTML-in-Canvas API's helper
//       returns a CSS transform that positions the real element so the browser's
//       native hit-testing lines up with the drawn 3D projection. This is the
//       "correct" path — but requires the API (absent here) AND a planar surface.
//   (B) Manual raycast → UV → synthetic hit: use R3F's raycaster to get the UV
//       coordinate on the mesh, map UV → panel-local pixels, find the element via
//       document.elementFromPoint on a positioned copy, and dispatch or simulate
//       the event. This is fragile and doesn't give real focus/IME.
//
// We implement (B) as a best-effort demo (compute which virtual button the UV
// falls on and fire its handler) and detect (A). The takeaway — recorded in the
// notes — is that robust 3D interaction is essentially unsolved without the API's
// getElementTransform on a planar element.
const HAS_HTML_TEXTURE = 'HTMLTexture' in THREE;

export default function Test_6_2_R3FInteraction() {
  const m = useInstruments();
  const feature = detectHtmlInCanvas();
  const [lastBtn, setLastBtn] = useState(null);
  const [uv, setUv] = useState(null);

  useEffect(() => {
    m.set('getElementTransformSupported', feature.getElementTransform ? 1 : 0);
    m.set('htmlTextureSupported', HAS_HTML_TEXTURE ? 1 : 0);
  }, [m, feature.getElementTransform]);

  // Virtual buttons laid out in the panel's UV space (0..1). We map a mesh UV hit
  // to one of these and fire its "handler".
  const buttons = useMemo(
    () => [
      { id: 'A', u0: 0.08, u1: 0.46, v0: 0.55, v1: 0.9, color: '#58a6ff' },
      { id: 'B', u0: 0.54, u1: 0.92, v0: 0.55, v1: 0.9, color: '#7ee787' },
      { id: 'C', u0: 0.08, u1: 0.92, v0: 0.12, v1: 0.45, color: '#f0b429' },
    ],
    [],
  );

  const handleUV = (u, v) => {
    setUv({ u, v });
    m.set('uvX', Math.round(u * 100) / 100);
    m.set('uvY', Math.round(v * 100) / 100);
    const hit = buttons.find((b) => u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1);
    if (hit) {
      setLastBtn(hit.id);
      m.inc('domHandlerFired');
    }
  };

  return (
    <TestLayout
      id="6.2"
      planRef="6.2"
      priority="🟠"
      title="3D interaction round-trip"
      hypothesis="Pointer events on a 3D mesh can be mapped back to the underlying React/DOM handlers — expected to be largely unsolved without getElementTransform on a planar element."
      method="Texture a button panel onto a mesh. Raycast pointer → UV → map to a virtual button and fire its handler (strategy B). Detect getElementTransform (strategy A). Document how far it works."
      pass="Clicking a button region on the mesh fires the corresponding handler."
      fail="No reliable mapping for real DOM focus/IME/native events; only synthetic region hits work (the expected gap)."
      pinnedMetrics={['getElementTransformSupported', 'uvX', 'uvY', 'domHandlerFired']}
      controls={
        <>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            last button fired: <span className="badge ok">{lastBtn ?? '—'}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
            UV hit: {uv ? `${uv.u.toFixed(2)}, ${uv.v.toFixed(2)}` : '—'}
          </div>
          <p className="muted">
            getElementTransform:{' '}
            <span className={`badge ${feature.getElementTransform ? 'ok' : 'bad'}`}>
              {feature.getElementTransform ? 'available' : 'unavailable'}
            </span>
          </p>
          <p className="muted">
            Strategy B (raycast → UV → region hit) is implemented and works for
            click-like taps. It does NOT provide real focus, text selection, IME,
            or native events — those need the DOM element positioned by strategy A.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Click on a colored region of the panel on the plane — does its id fire?</li>
          <li>Rotate/hover: does the UV readout track your cursor?</li>
          <li>
            Note the gap: no real caret/focus/native menu — synthetic region hits
            only. Robust interaction needs getElementTransform on a planar element.
          </li>
        </ul>
      }
    >
      <div>
        <div className="stage-label">Interactive panel on a plane (click the colored regions)</div>
        <div
          style={{
            width: 480,
            height: 340,
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid #3d4a5a',
          }}
        >
          <Canvas camera={{ position: [0, 0, 2.4] }}>
            <ambientLight intensity={0.9} />
            <directionalLight position={[2, 3, 4]} intensity={1} />
            <InteractivePlane buttons={buttons} onUV={handleUV} lastBtn={lastBtn} />
          </Canvas>
        </div>
      </div>
    </TestLayout>
  );
}

function InteractivePlane({ buttons, onUV, lastBtn }) {
  const meshRef = useRef(null);
  const m = useInstruments();
  const { texture, redraw } = useMemo(() => makePanelTexture(buttons), [buttons]);

  useEffect(() => {
    redraw(lastBtn);
    texture.needsUpdate = true;
  }, [lastBtn, redraw, texture]);

  // Gentle wobble so it reads as 3D.
  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.4;
    }
  });

  return (
    <mesh
      ref={meshRef}
      onPointerMove={(e) => {
        if (e.uv) m.set('meshHovered', 1);
      }}
      onPointerOut={() => m.set('meshHovered', 0)}
      onClick={(e) => {
        // e.uv is the texture coordinate at the hit point. Flip V to match our
        // top-left panel coordinate convention.
        if (e.uv) onUV(e.uv.x, 1 - e.uv.y);
      }}
    >
      <planeGeometry args={[2.2, 2.2]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}

// Paint the button panel into a CanvasTexture; highlight the last-fired button.
function makePanelTexture(buttons) {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const texture = new THREE.CanvasTexture(canvas);
  const redraw = (lastBtn) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('tap a region', S / 2, 40);
    for (const b of buttons) {
      // UV (top-left) → canvas pixels.
      const x = b.u0 * S;
      const y = (1 - b.v1) * S;
      const w = (b.u1 - b.u0) * S;
      const h = (b.v1 - b.v0) * S;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = lastBtn === b.id ? 1 : 0.7;
      roundRect(ctx, x, y, w, h, 16);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#04121f';
      ctx.font = '700 40px sans-serif';
      ctx.fillText(b.id, x + w / 2, y + h / 2 + 14);
    }
  };
  redraw(null);
  return { texture, redraw };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
