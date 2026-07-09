// mergeRefs.js — Combine multiple refs (callback or object) into one ref
// callback. Used to attach both the DPR observer and the paint-bridge to the
// same <canvas>.
export function mergeRefs(...refs) {
  return (node) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === 'function') ref(node);
      else ref.current = node;
    }
  };
}
