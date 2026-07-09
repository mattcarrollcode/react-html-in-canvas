// conformance/reactChecks.js — Conformance checks against REACT's invariants,
// specifically while React's output is being driven through the canvas paint
// bridge. Each has an oracle; a failure implicates REACT (or the React↔bridge
// contract). These mount real React trees into an off-screen container and
// assert on observable behavior.
//
// We render with react-dom/client and flush with a short timer (the suite runner
// awaits). We avoid `act()` (not reliably importable when bundled here) and
// instead assert on settled state.

import React from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';

const react = (id, description, fn) => ({ id, description, suspect: 'react', fn });

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

// Mount a component off-screen; returns { root, host, unmount }.
function mount(element) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;';
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(element);
  return {
    host,
    root,
    unmount() {
      try { root.unmount(); } catch { /* ignore */ }
      host.remove();
    },
  };
}

export const reactChecks = [
  react('R1', 'automatic batching: multiple setStates in one handler → one commit', async (ctx, a) => {
    let commits = 0;
    let clickHandler;
    function C() {
      const [x, setX] = React.useState(0);
      const [y, setY] = React.useState(0);
      const [z, setZ] = React.useState(0);
      React.useLayoutEffect(() => { commits++; });
      clickHandler = () => { setX((v) => v + 1); setY((v) => v + 1); setZ((v) => v + 1); };
      return React.createElement('div', null, `${x}${y}${z}`);
    }
    const m = mount(React.createElement(C));
    try {
      await tick();
      const base = commits;
      clickHandler();
      await tick();
      const delta = commits - base;
      a.note(`commits for 3 setStates: ${delta}`);
      a.equal(delta, 1, 'React should batch 3 setStates into exactly 1 commit');
    } finally {
      m.unmount();
    }
  }),

  react('R2', 'effect cleanup runs on unmount (no leak)', async (ctx, a) => {
    let mounts = 0, cleanups = 0;
    function C() {
      React.useEffect(() => { mounts++; return () => { cleanups++; }; }, []);
      return React.createElement('div', null, 'x');
    }
    const m = mount(React.createElement(C));
    try {
      await tick();
      m.unmount();
      await tick();
      a.note(`mounts=${mounts} cleanups=${cleanups}`);
      a.equal(cleanups, mounts, 'every mount should be matched by a cleanup');
    } finally {
      m.unmount();
    }
  }),

  react('R3', 'StrictMode double-invokes effects but stays balanced', async (ctx, a) => {
    let mounts = 0, cleanups = 0;
    function C() {
      React.useEffect(() => { mounts++; return () => { cleanups++; }; }, []);
      return React.createElement('div', null, 'x');
    }
    const m = mount(React.createElement(React.StrictMode, null, React.createElement(C)));
    try {
      await tick();
      // In dev StrictMode, mount→cleanup→mount: net live effects = 1, and mounts
      // should exceed cleanups by exactly the number of live instances (1).
      a.note(`StrictMode mounts=${mounts} cleanups=${cleanups}`);
      a.equal(mounts - cleanups, 1, 'net live effects should be exactly 1 under StrictMode');
      a.ok(mounts >= 1, 'effect should have mounted');
    } finally {
      m.unmount();
    }
  }),

  react('R4', 'controlled input reflects committed state exactly', async (ctx, a) => {
    let setValExternal;
    function C() {
      const [v, setV] = React.useState('');
      setValExternal = setV;
      return React.createElement('input', {
        value: v,
        onChange: (e) => setV(e.target.value),
        'data-testid': 'ci',
      });
    }
    const m = mount(React.createElement(C));
    try {
      await tick();
      const input = m.host.querySelector('[data-testid=ci]');
      // Drive via React state (oracle: DOM value must equal committed state).
      setValExternal('hello');
      await tick();
      a.equal(input.value, 'hello', 'input DOM value must equal committed React state');
      setValExternal('');
      await tick();
      a.equal(input.value, '', 'clearing state must clear the DOM value');
    } finally {
      m.unmount();
    }
  }),

  react('R5', 'layout effects run child→parent, before paint', async (ctx, a) => {
    const order = [];
    function Child() {
      React.useLayoutEffect(() => { order.push('child'); }, []);
      return React.createElement('div', null, 'c');
    }
    function Parent() {
      React.useLayoutEffect(() => { order.push('parent'); }, []);
      return React.createElement('div', null, React.createElement(Child));
    }
    const m = mount(React.createElement(Parent));
    try {
      await tick();
      a.note(`order: ${order.join(',')}`);
      a.equal(order[0], 'child', 'child layout effect should run before parent');
      a.equal(order[1], 'parent', 'parent layout effect should run after child');
    } finally {
      m.unmount();
    }
  }),

  react('R6', 'keyed list reorder preserves node identity (reconciliation)', async (ctx, a) => {
    let reorder;
    function C() {
      const [items, setItems] = React.useState(['a', 'b', 'c']);
      reorder = () => setItems((x) => [x[2], x[0], x[1]]);
      return React.createElement(
        'ul',
        null,
        items.map((it) => React.createElement('li', { key: it, 'data-k': it }, it)),
      );
    }
    const m = mount(React.createElement(C));
    try {
      await tick();
      const before = m.host.querySelector('[data-k=a]');
      before.__mark = 'kept';
      reorder();
      await tick();
      const after = m.host.querySelector('[data-k=a]');
      a.equal(after.__mark, 'kept', 'keyed node "a" should be the SAME DOM node after reorder');
    } finally {
      m.unmount();
    }
  }),

  react('R7', 'setState in useEffect converges (no runaway render loop)', async (ctx, a) => {
    let renders = 0;
    function C() {
      const [n, setN] = React.useState(0);
      renders++;
      React.useEffect(() => {
        if (n < 3) setN(n + 1); // bounded — must converge, not loop
      }, [n]);
      return React.createElement('div', null, String(n));
    }
    const m = mount(React.createElement(C));
    try {
      await tick(120);
      a.note(`renders=${renders}`);
      a.ok(renders <= 8, 'bounded effect-driven updates should converge (not loop)');
      a.equal(m.host.textContent, '3', 'should settle at n=3');
    } finally {
      m.unmount();
    }
  }),

  react('R8', 'portal children render into the target container', async (ctx, a) => {
    const target = document.createElement('div');
    target.id = 'portal-target';
    document.body.appendChild(target);
    function C() {
      return createPortal(
        React.createElement('span', { 'data-p': '1' }, 'portaled'),
        target,
      );
    }
    const m = mount(React.createElement(C));
    try {
      await tick();
      a.ok(target.querySelector('[data-p]'), 'portal content should be in the target container');
    } finally {
      m.unmount();
      target.remove();
    }
  }),
];
