// featureDetect.js — Detect the HTML-in-Canvas origin-trial surface WITHOUT
// hard-coding names. Chrome's blog + the WICG `canvas-place-element` repo use
// `drawElementImage`, but the repo name and Chrome's "details might change"
// warning mean we must probe defensively. Re-run this on every Canary update.
//
// Returns a frozen report object; call once and share it.

let cached = null;

function firstPresent(obj, names) {
  if (!obj) return null;
  for (const n of names) {
    if (n in obj) return n;
  }
  return null;
}

export function detectHtmlInCanvas() {
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  let ctx2d = null;
  try {
    ctx2d = canvas.getContext('2d');
  } catch {
    ctx2d = null;
  }

  // The 2D draw entry point has churned through several proposed names.
  const drawMethod = firstPresent(ctx2d, [
    'drawElementImage', // current blog + WICG repo name
    'drawElement', // earlier proposal / possible rename
    'placeElement', // repo is named canvas-place-element
  ]);

  // Snapshot API for OffscreenCanvas/worker transfer.
  const captureMethod = firstPresent(ctx2d, [
    'captureElementImage',
    'captureElement',
  ]);

  // 3D upload paths. IMPORTANT: use a FRESH canvas — a canvas is permanently
  // bound to its first context type, so calling getContext('webgl2') on the
  // canvas we already got a '2d' context from always returns null. (That bug
  // made `webgl` falsely null and produced an incorrect "texElementImage2D
  // absent" finding until conformance check C11, on its own canvas, caught it.)
  let gl = null;
  try {
    const glCanvas = document.createElement('canvas');
    gl = glCanvas.getContext('webgl2') || glCanvas.getContext('webgl');
  } catch {
    gl = null;
  }
  const webglMethod = firstPresent(gl, ['texElementImage2D', 'texElement2D']);

  // WebGPU queue method can only be probed if a device exists; we detect the
  // symbol name lazily elsewhere. Here we just note whether WebGPU exists.
  const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;

  const report = {
    // layoutsubtree is the REQUIRED opt-in attribute for drawElementImage, but it
    // canNOT be reliably feature-detected in Canary 152:
    //   - `'layoutsubtree' in canvas` (IDL property) → false (not reflected), and
    //   - setAttribute()+hasAttribute() → true in EVERY browser (false positive).
    // So we report the IDL-property probe (the honest "is it reflected?" signal),
    // but consumers that DRAW must always set the attribute regardless — the real
    // "is the feature usable?" signal is `supported` (the draw method's presence).
    layoutsubtreeReflected: 'layoutsubtree' in canvas,
    // Back-compat alias; treated as "usable" = draw present, since the attribute
    // is required-and-functional whenever draw exists.
    get layoutsubtree() {
      return Boolean(this.draw);
    },
    draw: drawMethod, // string name or null
    capture: captureMethod,
    requestPaint: 'requestPaint' in canvas,
    onpaint: 'onpaint' in canvas,
    getElementTransform: 'getElementTransform' in canvas,
    webgl: webglMethod,
    webgpu: hasWebGPU,
    // A single roll-up: is the core 2D path usable?
    get supported() {
      return Boolean(this.draw);
    },
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  };

  cached = Object.freeze(report);
  // Expose the resolved API surface to automated runners and the console. This
  // is the single most valuable artifact of a real Canary run: which method
  // names actually exist in this build.
  if (typeof window !== 'undefined') {
    window.__RHIC_FEATURE__ = cached;
  }
  return cached;
}

// Convenience: a short human string for the status banner.
export function featureSummary(report = detectHtmlInCanvas()) {
  if (report.supported) {
    return `HTML-in-Canvas ACTIVE — draw=${report.draw}${
      report.requestPaint ? ' +requestPaint' : ''
    }${report.onpaint ? ' +onpaint' : ''}`;
  }
  return 'HTML-in-Canvas NOT DETECTED — running DOM fallback (enable chrome://flags/#canvas-draw-element in Canary ≥149)';
}
