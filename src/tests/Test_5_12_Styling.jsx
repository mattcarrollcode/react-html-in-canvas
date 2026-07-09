/** @jsxImportSource @emotion/react */
import { useState } from 'react';
import styled from 'styled-components';
import { css } from '@emotion/react';
import { TestLayout } from '../components/TestLayout.jsx';
import { CanvasStage } from '../components/CanvasStage.jsx';
import { useInstruments } from '../lib/instrument.js';

// Test 5.12 — CSS-in-JS & styling systems.
// Runtime style injection (styled-components, Emotion) writes <style> into
// <head>. Does that cascade apply to a subtree drawn into a canvas? Also: CSS
// custom properties (do they resolve?) and @keyframes animation (expected to
// FREEZE, since paint is JS-driven — it only advances when a commit triggers a
// repaint, not on the browser's animation clock).
const SCBox = styled.div`
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(135deg, #ff7b72, #f0b429);
  color: #04121f;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
`;

const emotionStyle = css`
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(135deg, #58a6ff, #7ee787);
  color: #04121f;
  font-weight: 700;
`;

export default function Test_5_12_Styling() {
  const m = useInstruments();
  const [hue, setHue] = useState(210);

  return (
    <TestLayout
      id="5.12"
      planRef="5.12"
      priority="🟡"
      title="CSS-in-JS & styling systems"
      hypothesis="Runtime-injected styles (styled-components, Emotion) and CSS custom properties render in canvas; @keyframes animation does NOT animate independently (paint is JS-driven)."
      method="Render one box per system in the drawn subtree: styled-components, Emotion css, a CSS custom property driven by a slider, and a @keyframes spinner. Change the CSS var and confirm a commit repaints it."
      pass="All static styles render correctly; CSS var updates on commit."
      fail="Head-injected <style> not applied to drawn subtree; pseudo-elements missing; @keyframes frozen (expected)."
      pinnedMetrics={['cssVarHue', 'paint', 'commit']}
      controls={
        <>
          <div className="control-row">
            <span style={{ fontSize: 12, width: 30 }}>hue</span>
            <input
              type="range"
              min={0}
              max={360}
              value={hue}
              onChange={(e) => {
                const h = +e.target.value;
                setHue(h);
                m.set('cssVarHue', h);
              }}
            />
            <span style={{ fontSize: 12 }}>{hue}°</span>
          </div>
          <p className="muted">
            The CSS-var box updates via a commit (slider → setState → repaint).
            The @keyframes spinner should sit frozen unless another commit
            happens to repaint it at a new animation offset.
          </p>
        </>
      }
      notes={
        <ul className="notes-list">
          <li>Do the styled-components / Emotion boxes render with full styling?</li>
          <li>Does the CSS custom-property box track the slider?</li>
          <li>Does the @keyframes spinner actually spin, or freeze? (expected: freeze)</li>
          <li>Do <code>::before</code> pseudo-elements appear?</li>
        </ul>
      }
    >
      <CanvasStage width={480} height={360}>
        <div
          style={{
            width: 448,
            background: '#0d1b2a',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            // CSS custom property consumed below.
            '--demo-hue': hue,
          }}
        >
          <SCBox>styled-components box</SCBox>

          <div css={emotionStyle}>Emotion css-prop box</div>

          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: `hsl(var(--demo-hue) 70% 55%)`,
              color: '#04121f',
              fontWeight: 700,
            }}
          >
            CSS custom property: hsl(var(--demo-hue) …) = {hue}°
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="spin-demo" />
            <span style={{ color: '#fff', fontSize: 12, opacity: 0.7 }}>
              @keyframes spinner (watch for freeze)
            </span>
          </div>

          <PseudoBox />
        </div>
      </CanvasStage>

      {/* Global keyframes + pseudo-element styles injected the classic way. */}
      <style>{`
        @keyframes rhic-spin { to { transform: rotate(360deg); } }
        .spin-demo {
          width: 28px; height: 28px; border-radius: 6px;
          background: conic-gradient(#58a6ff, #7ee787, #f0b429, #58a6ff);
          animation: rhic-spin 1.2s linear infinite;
        }
        .pseudo-box { position: relative; padding: 12px 12px 12px 34px; border-radius: 8px;
          background: #12263a; color: #fff; font-size: 13px; }
        .pseudo-box::before { content: '★'; position: absolute; left: 12px; top: 11px;
          color: #f0b429; }
      `}</style>
    </TestLayout>
  );
}

function PseudoBox() {
  return <div className="pseudo-box">::before star should appear at left</div>;
}
