// useDpr.js — Keep a canvas's backing store sized to the true device pixel grid
// using devicePixelContentBoxSize (per the blog's anti-blur guidance), falling
// back to devicePixelRatio when the precise box isn't available.
//
// Returns { ref, cssSize, dpr }. Attach ref to the <canvas>. The canvas's CSS
// size is controlled by the caller (style/props); we only set width/height
// attributes (the backing store) and report the ratio.

import { useCallback, useEffect, useRef, useState } from 'react';

export function useDpr(onResize) {
  const ref = useRef(null);
  const [dpr, setDpr] = useState(
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  );
  const [cssSize, setCssSize] = useState({ width: 0, height: 0 });
  const cbRef = useRef(onResize);
  cbRef.current = onResize;

  const applySize = useCallback((cssW, cssH, ratio) => {
    const canvas = ref.current;
    if (!canvas) return;
    const bw = Math.max(1, Math.round(cssW * ratio));
    const bh = Math.max(1, Math.round(cssH * ratio));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    setDpr(ratio);
    setCssSize({ width: cssW, height: cssH });
    cbRef.current?.({ cssW, cssH, ratio, backingW: bw, backingH: bh });
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    let ro;
    const handle = (entries) => {
      for (const entry of entries) {
        // Prefer the exact device-pixel box (crispest); fall back gracefully.
        const dpBox = entry.devicePixelContentBoxSize?.[0];
        const contentBox = entry.contentBoxSize?.[0];
        if (dpBox) {
          const ratio =
            contentBox && contentBox.inlineSize
              ? dpBox.inlineSize / contentBox.inlineSize
              : window.devicePixelRatio || 1;
          applySize(
            dpBox.inlineSize / ratio,
            dpBox.blockSize / ratio,
            ratio,
          );
        } else if (contentBox) {
          const ratio = window.devicePixelRatio || 1;
          applySize(contentBox.inlineSize, contentBox.blockSize, ratio);
        } else {
          const rect = canvas.getBoundingClientRect();
          applySize(rect.width, rect.height, window.devicePixelRatio || 1);
        }
      }
    };

    try {
      ro = new ResizeObserver(handle);
      // devicePixelContentBoxSize requires the observe box option in some builds.
      ro.observe(canvas, { box: 'device-pixel-content-box' });
    } catch {
      // Older browsers: fall back to content-box observation.
      ro = new ResizeObserver(handle);
      ro.observe(canvas);
    }

    // Also react to DPR changes (zoom / monitor move). The media query must be
    // re-armed whenever dpr changes — it fires once, for the resolution it was
    // created with. (Earlier this effect didn't depend on `dpr`, so the listener
    // watched the *initial* dpr forever and went deaf after the first change.)
    const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
    const onDprChange = () => {
      const rect = canvas.getBoundingClientRect();
      applySize(rect.width, rect.height, window.devicePixelRatio || 1);
    };
    mq.addEventListener?.('change', onDprChange);

    return () => {
      ro?.disconnect();
      mq.removeEventListener?.('change', onDprChange);
    };
    // dpr is a dep so the media query re-arms after each DPR change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applySize, dpr]);

  return { ref, cssSize, dpr };
}
