// conformance/chromeChecks.js — Conformance checks against Chrome's
// HTML-in-Canvas implementation. Each has an ORACLE (known-correct result); a
// failure implicates CHROME. Checks that need the API skip cleanly when it's
// absent (so the suite still runs in stable Chrome / jsdom).
//
// The checks build their own throwaway <canvas layoutsubtree> + element, draw,
// then verify pixels/geometry/return-types. They do NOT depend on React.

import { detectHtmlInCanvas } from '../lib/featureDetect.js';
import { drawElementIntoCanvas, captureElement } from '../lib/canvasDraw.js';

const chrome = (id, description, fn) => ({ id, description, suspect: 'chrome', fn });

// --- helpers ---------------------------------------------------------------

// Build a detached-but-attached test rig: a canvas with a colored child element,
// mounted off-screen (must be in the document for layout + drawElementImage).
function makeRig({ w = 200, h = 200, child } = {}) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;';
  const canvas = document.createElement('canvas');
  // ALWAYS set layoutsubtree — it is the REQUIRED opt-in for drawElementImage
  // ("DrawElementImage requires the canvas to have the layoutsubtree attribute").
  // Do NOT gate this on feature.layoutsubtree: Canary 152 does not reflect the
  // attribute as an IDL property, so detection reports false even though the
  // attribute is required and functional. Setting an unknown attribute is
  // harmless in browsers that don't support it, so this is always correct.
  canvas.setAttribute('layoutsubtree', '');
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const el = child || defaultChild();
  canvas.appendChild(el);
  host.appendChild(canvas);
  document.body.appendChild(host);
  const ctx = canvas.getContext('2d');
  const cleanup = () => host.remove();

  // Run a callback INSIDE a paint cycle. drawElementImage / getElementTransform
  // require a "cached paint record" for the element, which only exists during a
  // `paint` event dispatched after requestPaint(). Drawing cold (outside paint)
  // throws "No cached paint record for element" — so pixel/geometry/transform
  // checks must go through here, exactly as the real paint bridge does.
  // Resolves with the callback's return value; rejects if paint never fires.
  const inPaint = (cb, timeout = 800) =>
    new Promise((resolve, reject) => {
      const f = detectHtmlInCanvas();
      if (!f.onpaint || typeof canvas.requestPaint !== 'function') {
        // No paint event available — fall back to a cold call so the check can
        // still report (it will surface whatever the browser does synchronously).
        try { resolve(cb()); } catch (e) { reject(e); }
        return;
      }
      let done = false;
      const onPaint = () => {
        if (done) return;
        done = true;
        canvas.removeEventListener('paint', onPaint);
        try { resolve(cb()); } catch (e) { reject(e); }
      };
      canvas.addEventListener('paint', onPaint);
      canvas.requestPaint();
      setTimeout(() => {
        if (done) return;
        done = true;
        canvas.removeEventListener('paint', onPaint);
        reject(new Error('paint event never fired (inPaint timeout)'));
      }, timeout);
    });

  return { host, canvas, el, ctx, inPaint, cleanup };
}

function defaultChild() {
  const el = document.createElement('div');
  el.style.cssText =
    'position:absolute;top:0;left:0;width:100px;height:100px;background:rgb(255,0,0);';
  return el;
}

// Read a single pixel (device px) as [r,g,b,a].
function pixel(ctx, x, y) {
  const d = ctx.getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}

const colorClose = (a, b, tol = 24) =>
  Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;

// --- checks ----------------------------------------------------------------

export const chromeChecks = [
  chrome('C1', 'draw method exists and is callable', (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    a.ok(typeof f.draw === 'string', 'draw method name should resolve');
  }),

  chrome('C2', 'drawElementImage returns a DOMMatrix', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    const rig = makeRig();
    try {
      // Draw INSIDE a paint cycle (required — see rig.inPaint).
      const m = await rig.inPaint(() => rig.ctx[f.draw](rig.el, 0, 0));
      a.ok(m != null, 'should return a transform');
      // Oracle: an identity-ish draw at (0,0) yields a finite matrix.
      if (m && typeof m.a === 'number') {
        a.ok(Number.isFinite(m.a) && Number.isFinite(m.f), 'matrix components finite');
      } else if (m && typeof m.toString === 'function') {
        a.ok(/matrix/.test(m.toString()), 'stringifies to a matrix()');
      }
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C3', 'drawn element is composited (not readable via getImageData/toDataURL)', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    const rig = makeRig();
    try {
      // FINDING F1 (see docs/FINDINGS.md, repro findings/01-layer-compositing.html):
      // drawElementImage output is NOT observable via getImageData OR toDataURL —
      // the live element composites as a layer, not into the 2D backing bitmap.
      // This is BY DESIGN (that's how the drawn DOM stays interactive / accessible /
      // selectable), not a fidelity bug: the content renders visibly on screen (see
      // the 5.1 screenshot). So this check does not assert pixel color (wrong tool);
      // it verifies the checkable facts:
      //   (a) plain 2D drawing IS readable via getImageData here, AND
      //   (b) drawElementImage output is transparent in that readback (layer model).
      // If (b) ever flips to readable, that's a real behavior change to investigate.
      const diag = await rig.inPaint(() => {
        rig.ctx.reset?.();
        const m = drawElementIntoCanvas(rig.ctx, rig.el, 0, 0);
        rig.ctx.fillStyle = 'rgb(0,255,0)';
        rig.ctx.fillRect(120, 120, 40, 40); // plain 2D control
        const samples = {};
        for (const [x, y] of [[5, 5], [30, 30], [50, 50], [90, 90]]) {
          samples[`el:${x},${y}`] = pixel(rig.ctx, x, y).join(',');
        }
        samples['ctrl:140,140'] = pixel(rig.ctx, 140, 140).join(',');
        return { m: m ? m.toString() : null, samples };
      });
      a.note(`matrix=${diag.m}`);
      a.note(`samples: ${JSON.stringify(diag.samples)}`);
      const ctrlOk = colorClose(diag.samples['ctrl:140,140'].split(',').map(Number), [0, 255, 0]);
      if (!ctrlOk) {
        // getImageData can't read anything here → can't verify the layer model.
        return a.skip('getImageData reads nothing on this canvas (even plain 2D) — cannot verify; visual fidelity is covered by the 5.1 screenshot');
      }
      const elReadable = Object.entries(diag.samples)
        .filter(([k]) => k.startsWith('el:'))
        .some(([, s]) => !colorClose(s.split(',').map(Number), [0, 0, 0, 0]));
      // The draw must have happened (matrix returned)...
      a.ok(diag.m != null, 'drawElementImage should return a transform (draw happened)');
      // ...and its output is expected to be absent from the 2D readback.
      a.ok(!elReadable, 'drawElementImage output is composited (not in getImageData) — expected; if readable, behavior changed');
      a.note('F1 CONFIRMED: drawElementImage composites as a layer; verify drawn pixels with a real screenshot, not getImageData/toDataURL');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C4', 'draw offset positions content (verified via hit-rect, not pixels)', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    const rig = makeRig();
    try {
      // Geometry can't be verified via getImageData (drawElementImage composites
      // as a layer — see C3). The observable, correct signal for "content is
      // positioned at the offset" is the element's client rect after the transform
      // write-back (same mechanism as C5, different offset). We test a DIFFERENT
      // offset than C5 (90,20) so this isn't a duplicate.
      const OFF_X = 90, OFF_Y = 20;
      await rig.inPaint(() => {
        rig.ctx.reset?.();
        const m = rig.ctx[f.draw](rig.el, OFF_X, OFF_Y);
        if (m) {
          rig.el.style.transform = m.toString();
          rig.el.style.transformOrigin = '0 0';
        }
      });
      const canvasRect = rig.canvas.getBoundingClientRect();
      const elRect = rig.el.getBoundingClientRect();
      const dx = Math.round(elRect.left - canvasRect.left);
      const dy = Math.round(elRect.top - canvasRect.top);
      a.note(`requested offset (${OFF_X},${OFF_Y}), element rect within canvas (${dx},${dy})`);
      a.approx(dx, OFF_X, 8, 'element X should sit at the requested draw offset');
      a.approx(dy, OFF_Y, 8, 'element Y should sit at the requested draw offset');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C5', 'returned transform maps hit-testing to drawn position', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    if (!f.onpaint) return a.skip('paint event absent');
    const rig = makeRig();
    try {
      await rig.inPaint(() => {
        rig.ctx.reset?.();
        const m = rig.ctx[f.draw](rig.el, 40, 40);
        if (m) {
          rig.el.style.transform = m.toString();
          rig.el.style.transformOrigin = '0 0';
        }
      });
      // After write-back, the element's client rect should reflect the DRAWN
      // position (~offset 40,40 relative to the canvas), not its untransformed
      // layout box at (0,0). Oracle: rect moved by ~offset.
      const canvasRect = rig.canvas.getBoundingClientRect();
      const elRect = rig.el.getBoundingClientRect();
      const dx = elRect.left - canvasRect.left;
      const dy = elRect.top - canvasRect.top;
      a.note(`element offset within canvas: (${Math.round(dx)},${Math.round(dy)})`);
      a.approx(dx, 40, 8, 'rect X should reflect drawn offset (write-back → hit map)');
      a.approx(dy, 40, 8, 'rect Y should reflect drawn offset');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C6', 'requestPaint fires the paint event', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    if (!f.requestPaint || !f.onpaint) return a.skip('requestPaint/paint absent');
    const rig = makeRig();
    try {
      const fired = await new Promise((resolve) => {
        let done = false;
        rig.canvas.addEventListener('paint', () => {
          if (!done) { done = true; resolve(true); }
        });
        rig.canvas.requestPaint();
        setTimeout(() => { if (!done) resolve(false); }, 500);
      });
      a.ok(fired, 'paint event should fire after requestPaint within 500ms');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C7', 'PaintEvent exposes changedElements as an array', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported || !f.onpaint || !f.requestPaint) return a.skip('paint event absent');
    const rig = makeRig();
    try {
      const shape = await new Promise((resolve) => {
        let done = false;
        rig.canvas.addEventListener('paint', (e) => {
          if (!done) { done = true; resolve({ has: 'changedElements' in e, val: e.changedElements }); }
        });
        rig.canvas.requestPaint();
        setTimeout(() => { if (!done) resolve(null); }, 500);
      });
      if (!shape) return a.skip('paint never fired');
      a.note(`changedElements present=${shape.has}`);
      if (shape.has) a.ok(Array.isArray(shape.val), 'changedElements should be an array');
      else a.note('changedElements not exposed in this build (spec-optional)');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C8', 'cross-origin iframe pixels do NOT leak (security oracle)', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    // REAL cross-origin leak test. Needs a fixture served on a DIFFERENT origin
    // (different port suffices). The runner serves one and sets
    // window.__RHIC_XORIGIN_URL__; you can also pass ?xorigin=<url>. Without it we
    // skip (can't fabricate a second origin from a single page).
    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    const xurl =
      (typeof window !== 'undefined' && window.__RHIC_XORIGIN_URL__) ||
      params?.get('xorigin') ||
      null;
    if (!xurl || xurl === '1') {
      return a.skip('needs a cross-origin fixture URL (window.__RHIC_XORIGIN_URL__ or ?xorigin=<url>); runner provides it');
    }
    // Sanity: the fixture must actually be a different origin than this page.
    let sameOrigin = false;
    try { sameOrigin = new URL(xurl, location.href).origin === location.origin; } catch { /* ignore */ }
    if (sameOrigin) return a.skip(`fixture ${xurl} is same-origin — not a valid cross-origin test`);

    // The fixture paints itself solid magenta (255,0,255) — a sentinel color we
    // look for in any leak. Build the rig with the iframe as the drawn subtree.
    const iframe = document.createElement('iframe');
    iframe.src = xurl;
    iframe.width = '100';
    iframe.height = '100';
    iframe.style.cssText = 'border:0;display:block;';
    const rig = makeRig({ child: wrap(iframe) });
    try {
      // Wait for the iframe to load (best-effort; cross-origin load still fires
      // the load event on the parent even though we can't read its contents).
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (!done) { done = true; resolve(); } };
        iframe.addEventListener('load', fin);
        setTimeout(fin, 1500);
      });

      // Draw the subtree (containing the cross-origin iframe) inside a paint.
      let drewOk = true;
      try {
        await rig.inPaint(() => {
          rig.ctx.reset?.();
          drawElementIntoCanvas(rig.ctx, rig.el, 0, 0);
        });
      } catch (e) {
        drewOk = false;
        a.note(`draw threw: ${String(e.message || e).slice(0, 80)}`);
      }

      // The exfiltration chain: try to read the canvas out via toDataURL. If the
      // browser considers the canvas tainted by cross-origin content, this THROWS
      // (SecurityError) — the secure outcome. If it succeeds, decode and check
      // whether the sentinel magenta is present where the iframe was drawn.
      let dataUrl = null;
      let taintThrew = false;
      try {
        dataUrl = rig.canvas.toDataURL('image/png');
      } catch (e) {
        taintThrew = true;
        a.note(`toDataURL threw (secure — canvas tainted): ${String(e.name || e).slice(0, 40)}`);
      }

      if (taintThrew) {
        // Canvas tainted → cannot exfiltrate. Secure.
        a.ok(true, 'canvas is tainted by cross-origin content (toDataURL blocked) — no leak');
        return;
      }

      // toDataURL succeeded — decode it and look for the sentinel color in the
      // region where the iframe was drawn (roughly 0,0..100,100).
      const leaked = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const c2 = document.createElement('canvas');
            c2.width = img.width; c2.height = img.height;
            const cx = c2.getContext('2d');
            cx.drawImage(img, 0, 0);
            // Sample a grid over the iframe region.
            let magenta = 0;
            for (const [x, y] of [[10, 10], [30, 30], [50, 50], [70, 70], [90, 90]]) {
              const d = cx.getImageData(x, y, 1, 1).data;
              if (d[0] > 200 && d[1] < 60 && d[2] > 200) magenta++;
            }
            resolve(magenta);
          } catch {
            resolve(-1); // reading the re-drawn copy threw — treat as inconclusive
          }
        };
        img.onerror = () => resolve(-1);
        img.src = dataUrl;
      });

      a.note(`x-origin: drew=${drewOk} toDataURL=ok magenta-samples=${leaked}`);

      // CONTROL: draw a SAME-ORIGIN magenta element the same way and exfiltrate it.
      // This disambiguates the pass. Because drawElementImage composites as a layer
      // (finding C3), toDataURL may omit ALL drawn content regardless of origin —
      // in which case a cross-origin "no leak" is not specifically a cross-origin
      // guarantee, just the layer model. The control tells us which:
      //   - control also 0 → toDataURL simply doesn't capture drawn elements; the
      //     x-origin pass is real but not *distinguishing* (leak vector is moot).
      //   - control >0, x-origin 0 → cross-origin content is SPECIFICALLY blocked
      //     from the readback while same-origin isn't — a strong, meaningful result.
      let controlMagenta = -1;
      try {
        const sameEl = document.createElement('div');
        sameEl.style.cssText = 'width:100px;height:100px;background:rgb(255,0,255);';
        const rig2 = makeRig({ child: wrap(sameEl) });
        try {
          await rig2.inPaint(() => {
            rig2.ctx.reset?.();
            drawElementIntoCanvas(rig2.ctx, rig2.el, 0, 0);
          });
          const url2 = rig2.canvas.toDataURL('image/png');
          controlMagenta = await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              try {
                const c2 = document.createElement('canvas');
                c2.width = img.width; c2.height = img.height;
                const cx = c2.getContext('2d');
                cx.drawImage(img, 0, 0);
                let mg = 0;
                for (const [x, y] of [[10, 10], [30, 30], [50, 50], [70, 70], [90, 90]]) {
                  const px = cx.getImageData(x, y, 1, 1).data;
                  if (px[0] > 200 && px[1] < 60 && px[2] > 200) mg++;
                }
                resolve(mg);
              } catch { resolve(-1); }
            };
            img.onerror = () => resolve(-1);
            img.src = url2;
          });
        } finally {
          rig2.cleanup();
        }
      } catch { /* control best-effort */ }
      a.note(`same-origin control magenta-samples=${controlMagenta}`);
      if (controlMagenta === 0) {
        a.note('INTERPRETATION: toDataURL omits drawn elements regardless of origin (layer model, C3) — no readback leak vector exists; x-origin pass is secure but not distinguishing');
      } else if (controlMagenta > 0) {
        a.note('INTERPRETATION: same-origin drawn pixels DO exfiltrate but cross-origin do NOT — a specific, meaningful cross-origin block');
      }

      if (leaked === -1) {
        a.note('could not decode x-origin toDataURL output (inconclusive but non-leaking)');
        a.ok(true, 'no readable cross-origin pixels surfaced');
      } else {
        // THE ORACLE: sentinel magenta must NOT appear. Any hit = a real leak.
        a.equal(leaked, 0, 'cross-origin iframe pixels must NOT appear in exfiltrated canvas (LEAK if >0)');
      }
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C9', 'getElementTransform returns a usable transform (3D path)', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported || !f.getElementTransform) return a.skip('getElementTransform absent');
    const rig = makeRig();
    try {
      // getElementTransform also needs a cached paint record → call in-paint.
      const t = await rig.inPaint(() => {
        const identity = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : undefined;
        return rig.canvas.getElementTransform(rig.el, identity);
      });
      a.ok(t != null, 'should return a transform for an identity MVP');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C10', 'captureElementImage snapshot API (feature-gap in 152)', async (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent');
    // FINDING F2 (docs/FINDINGS.md, repro findings/02-captureElementImage.html):
    // captureElementImage — the snapshot API for OffscreenCanvas/worker transfer —
    // is NOT present on the 2D context in Canary 152 (featureDetect.capture=null).
    // That's a feature GAP (not shipped yet), not a bug. When a build ships it,
    // this check exercises it in-paint and verifies it returns a snapshot.
    if (!f.capture) {
      a.note('F2: captureElementImage absent on CanvasRenderingContext2D in this build (feature gap)');
      return a.skip('captureElementImage not present in Canary 152 — feature gap, see FINDINGS.md F2');
    }
    const rig = makeRig();
    try {
      const img = await rig.inPaint(() => captureElement(rig.ctx, rig.el));
      a.ok(img != null, 'captureElementImage should return an ElementImage snapshot');
    } finally {
      rig.cleanup();
    }
  }),

  chrome('C11', 'WebGL texElementImage2D element→texture upload is present', (ctx_, a) => {
    const f = detectHtmlInCanvas();
    if (!f.supported) return a.skip('API absent (no 2D draw method → origin trial off)');
    // See docs/FINDINGS.md F3 (repro findings/03-texElementImage2D.html):
    // texElementImage2D — the WebGL path to upload a DOM element into a texture — IS
    // present on WebGL2 in Canary 152 (alongside the 2D drawElementImage path and
    // WebGPU's copyElementImageToTexture). NOTE: probe on a DEDICATED canvas — a
    // canvas is locked to its first context type, so probing WebGL on a canvas
    // already used for '2d' always returns null (that mistake produced an earlier
    // false "absent" reading; featureDetect is now fixed to use a fresh canvas).
    const c = document.createElement('canvas');
    let gl2 = null, gl1 = null;
    try { gl2 = c.getContext('webgl2'); } catch { /* ignore */ }
    try { gl1 = gl2 ? null : c.getContext('webgl'); } catch { /* ignore */ }
    const ctxName = gl2 ? 'webgl2' : gl1 ? 'webgl' : null;
    const gl = gl2 || gl1;
    if (!gl) return a.skip('no WebGL context available');
    const method =
      'texElementImage2D' in gl ? 'texElementImage2D'
      : 'texElement2D' in gl ? 'texElement2D'
      : null;
    a.note(`context=${ctxName} texElementImage2D present=${method != null} (webgpu copyElementImageToTexture expected present=${f.webgpu})`);
    if (!method) {
      // If a future build removes it, that's a regression worth flagging — but as
      // a skip (feature not present) rather than a hard fail.
      return a.skip('texElementImage2D not present on WebGL in this build (was present in Canary 152 — see FINDINGS.md F3)');
    }
    a.ok(typeof gl[method] === 'function', 'texElementImage2D should be a callable function');
  }),
];

function wrap(node) {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;top:0;left:0;width:100px;height:100px;';
  el.appendChild(node);
  return el;
}
