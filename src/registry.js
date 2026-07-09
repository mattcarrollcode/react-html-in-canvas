// registry.js — Central, ordered list of all test pages. Each entry lazy-loads
// its module (default export = the page component). Agents adding a page MUST:
//   1. create src/tests/<file>.jsx with a default-exported component, and
//   2. add one entry here in plan order.
// The router and nav are generated from this list.

import { lazy } from 'react';

export const TESTS = [
  {
    id: 'C0',
    slug: 'conformance',
    title: 'Conformance suite (Chrome + React oracles)',
    priority: '🔴',
    group: 'Conformance (assertion-based)',
    load: () => import('./tests/Test_Conformance.jsx'),
  },
  {
    id: '5.1',
    slug: 'static-fidelity',
    title: 'Static render fidelity',
    priority: '🔴',
    group: '2D — Core loop',
    load: () => import('./tests/Test_5_1_StaticFidelity.jsx'),
  },
  {
    id: '5.2',
    slug: 'repaint-propagation',
    title: 'Re-render → repaint propagation',
    priority: '🔴',
    group: '2D — Core loop',
    load: () => import('./tests/Test_5_2_RepaintPropagation.jsx'),
  },
  {
    id: '5.3',
    slug: 'async-settling',
    title: 'Async content settling',
    priority: '🔴',
    group: '2D — Core loop',
    load: () => import('./tests/Test_5_3_AsyncSettling.jsx'),
  },
  {
    id: '5.4',
    slug: 'controlled-forms',
    title: 'Controlled inputs & forms',
    priority: '🔴',
    group: '2D — Interaction',
    load: () => import('./tests/Test_5_4_ControlledForms.jsx'),
  },
  {
    id: '5.5',
    slug: 'transform-style-ownership',
    title: 'Transform write-back vs React style',
    priority: '🔴',
    group: '2D — Interaction',
    load: () => import('./tests/Test_5_5_TransformStyle.jsx'),
  },
  {
    id: '5.6',
    slug: 'hit-testing',
    title: 'Event hit-testing under transform',
    priority: '🔴',
    group: '2D — Interaction',
    load: () => import('./tests/Test_5_6_HitTesting.jsx'),
  },
  {
    id: '5.7',
    slug: 'event-delegation',
    title: 'React event delegation & root placement',
    priority: '🟠',
    group: '2D — Interaction',
    load: () => import('./tests/Test_5_7_EventDelegation.jsx'),
  },
  {
    id: '5.8',
    slug: 'measurement',
    title: 'DOM measurement correctness',
    priority: '🟠',
    group: '2D — Real-world',
    load: () => import('./tests/Test_5_8_Measurement.jsx'),
  },
  {
    id: '5.9',
    slug: 'focus-selection',
    title: 'Focus, tab order, selection',
    priority: '🟠',
    group: '2D — Interaction',
    load: () => import('./tests/Test_5_9_FocusSelection.jsx'),
  },
  {
    id: '5.10',
    slug: 'strictmode',
    title: 'StrictMode / dev vs prod',
    priority: '🟠',
    group: '2D — Real-world',
    load: () => import('./tests/Test_5_10_StrictMode.jsx'),
  },
  {
    id: '5.11',
    slug: 'concurrent',
    title: 'Concurrent React features',
    priority: '🟠',
    group: '2D — Real-world',
    load: () => import('./tests/Test_5_11_Concurrent.jsx'),
  },
  {
    id: '5.12',
    slug: 'css-in-js',
    title: 'CSS-in-JS & styling systems',
    priority: '🟡',
    group: '2D — Real-world',
    load: () => import('./tests/Test_5_12_Styling.jsx'),
  },
  {
    id: '5.13',
    slug: 'portals-context',
    title: 'Portals, providers & context',
    priority: '🟡',
    group: '2D — Real-world',
    load: () => import('./tests/Test_5_13_PortalsContext.jsx'),
  },
  {
    id: '5.14',
    slug: 'animation',
    title: 'Animation & continuous paint',
    priority: '🟡',
    group: '2D — Polish',
    load: () => import('./tests/Test_5_14_Animation.jsx'),
  },
  {
    id: '5.15',
    slug: 'changed-elements',
    title: 'Multiple elements & changedElements',
    priority: '🟡',
    group: '2D — Polish',
    load: () => import('./tests/Test_5_15_ChangedElements.jsx'),
  },
  {
    id: '5.16',
    slug: 'accessibility',
    title: 'Accessibility tree',
    priority: '🟡',
    group: '2D — Polish',
    load: () => import('./tests/Test_5_16_Accessibility.jsx'),
  },
  {
    id: '5.17',
    slug: 'devtools',
    title: 'DevTools inspectability',
    priority: '🟡',
    group: '2D — Polish',
    load: () => import('./tests/Test_5_17_DevTools.jsx'),
  },
  {
    id: '5.18',
    slug: 'offscreen-worker',
    title: 'OffscreenCanvas / worker capture',
    priority: '🟡',
    group: '2D — Polish',
    load: () => import('./tests/Test_5_18_Offscreen.jsx'),
  },
  {
    id: '6.1',
    slug: 'r3f-baseline',
    title: 'R3F baseline (HTMLTexture on a mesh)',
    priority: '🔴',
    group: '3D — R3F/WebGL/WebGPU',
    load: () => import('./tests/Test_6_1_R3FBaseline.jsx'),
  },
  {
    id: '6.2',
    slug: 'r3f-interaction',
    title: '3D interaction round-trip',
    priority: '🟠',
    group: '3D — R3F/WebGL/WebGPU',
    load: () => import('./tests/Test_6_2_R3FInteraction.jsx'),
  },
  {
    id: '6.3',
    slug: 'texture-timing',
    title: 'Texture update timing',
    priority: '🟠',
    group: '3D — R3F/WebGL/WebGPU',
    load: () => import('./tests/Test_6_3_TextureTiming.jsx'),
  },
  {
    id: '6.4',
    slug: 'webgpu',
    title: 'WebGPU path (copyElementImageToTexture)',
    priority: '🟡',
    group: '3D — R3F/WebGL/WebGPU',
    load: () => import('./tests/Test_6_4_WebGPU.jsx'),
  },
  {
    id: '6.5',
    slug: 'texture-perf',
    title: 'Element→texture upload perf',
    priority: '🟡',
    group: '3D — R3F/WebGL/WebGPU',
    load: () => import('./tests/Test_6_5_TexturePerf.jsx'),
  },
];

export function findTest(slug) {
  return TESTS.find((t) => t.slug === slug);
}

export function groupedTests() {
  const groups = new Map();
  for (const t of TESTS) {
    if (!groups.has(t.group)) groups.set(t.group, []);
    groups.get(t.group).push(t);
  }
  return [...groups.entries()];
}
