import { useEffect, useState } from 'react';

// useHashRoute — dependency-free hash router. Route is the string after '#/'.
// e.g. #/t/static-fidelity -> 't/static-fidelity'. Empty -> '' (home).
export function useHashRoute() {
  const [route, setRoute] = useState(() => parse());
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

function parse() {
  const h = window.location.hash || '';
  return h.replace(/^#\/?/, '');
}

export function navigate(to) {
  window.location.hash = `#/${to}`;
}
