import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// StrictMode is toggizable via ?strict=0 or localStorage, because Test 5.10
// specifically compares StrictMode on/off (double-invoke of effects can leak
// paint listeners / double requestPaint calls).
function strictEnabled() {
  const url = new URL(window.location.href);
  const q = url.searchParams.get('strict');
  if (q === '0' || q === 'off') return false;
  if (q === '1' || q === 'on') return true;
  const stored = localStorage.getItem('rhic:strict');
  return stored == null ? true : stored === '1';
}

const useStrict = strictEnabled();
// Expose the current mode for the UI badge.
window.__RHIC_STRICT__ = useStrict;

const root = createRoot(document.getElementById('root'));
root.render(useStrict ? (
  <StrictMode>
    <App />
  </StrictMode>
) : (
  <App />
));
