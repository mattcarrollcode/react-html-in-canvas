import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The harness is a static SPA. We keep the config minimal so it runs against
// Chrome Canary with the HTML-in-Canvas flag without any special server logic.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // allow LAN access for testing on other machines / Canary installs
  },
  build: {
    target: 'esnext', // origin-trial browsers are new; no need to down-level
    sourcemap: true,
  },
});
