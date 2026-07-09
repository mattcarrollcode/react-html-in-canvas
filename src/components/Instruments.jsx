import { useInstrumentSnapshot, instruments } from '../lib/instrument.js';

// Instruments — a live overlay showing whatever metrics the current page has
// recorded (paint/commit counts, latencies, fps, custom keys). Order-stable and
// scrollable so pages can invent arbitrary keys.
export function Instruments({ pinned = [] }) {
  const snap = useInstrumentSnapshot();
  const keys = Object.keys(snap);
  // Show pinned keys first (in given order), then the rest alphabetically.
  const rest = keys.filter((k) => !pinned.includes(k)).sort();
  const ordered = [...pinned.filter((k) => k in snap), ...rest];

  return (
    <div className="instruments">
      <div className="instruments-head">
        <span>Instruments</span>
        <button className="btn-tiny" onClick={() => instruments.reset()}>
          reset
        </button>
      </div>
      {ordered.length === 0 ? (
        <div className="instruments-empty">no metrics yet</div>
      ) : (
        <table>
          <tbody>
            {ordered.map((k) => (
              <tr key={k}>
                <td className="metric-key">{k}</td>
                <td className="metric-val">{formatVal(snap[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function formatVal(v) {
  if (typeof v === 'number') {
    return Number.isInteger(v) ? v : v.toFixed(2);
  }
  return String(v);
}
