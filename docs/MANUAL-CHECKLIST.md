# Manual checklist — the human-only tests

The automated runner (`npm run test:canary`) now drives clicks/typing/toggles for
most tests and captures metrics + screenshots. But some things a script cannot
judge: **motion** (flicker/jump), **native browser UI** (find-in-page, right-click
menus), **assistive tech** (screen readers), and **subjective feel** (caret
tracking while typing fast). Do these by hand in Canary.

**Setup:** `npm run dev` → open in **Canary** (banner green) and in **stable
Chrome** (control). ~20–30 min total. Record each in `docs/RESULTS.md`.

---

## Must-do (make-or-break for shipping)

### 5.4 Controlled forms — caret & native editing  ⏱️2m
- [ ] Type fast in the drawn input. Does text keep up, or lag/reset?
- [ ] Is the **caret** positioned correctly, and does it blink where expected?
- [ ] Drag-select text with the mouse — does selection anchor to the right glyphs?
- [ ] **Cmd/Ctrl+C** to copy, paste elsewhere — does native copy work?
- [ ] **Right-click** a field — does the native context menu appear?
- [ ] Try an IME / dead keys (e.g. `⌥e e` → é). Do composition events fire
      (watch `compositionEvents` metric)?

### 5.9 Focus & find-in-page  ⏱️2m
- [ ] Tab / Shift+Tab through fields — is the order sane and the **focus ring
      visible at the drawn position** (not the layout box)?
- [ ] **Cmd/Ctrl+F** for the sentinel word `xyzzy` — does find-in-page locate &
      highlight text that only exists inside the canvas?

### 5.5 Transform-vs-style — the MOTION  ⏱️1m
- [ ] The automated run proved the conflict variant paints 2×. Now **watch it**:
      does variant 2 (React sets transform) visibly **jump/flicker** each tick
      while variant 1 (safe) stays rock-steady?

### 5.8 Measurement — popover placement  ⏱️2m
- [ ] The subtree is drawn at an offset. Click "Place popover at
      getBoundingClientRect". Does the popover land **on the button** (measurement
      = draw-space) or **at the top-left / wrong spot** (measurement =
      layout-space)? This is the predicted failure — confirm which.
- [ ] Scroll the react-window list — are the right rows rendered?

---

## Should-do

### 5.2 Repaint — the bridge-OFF proof  ⏱️1m
- [ ] Uncheck "Manual paint bridge", click Increment. Does the **canvas freeze**
      while the button label (DOM) keeps counting? That's the proof repaint isn't
      automatic. (Automated run only covered bridge-ON.)

### 5.12 CSS-in-JS — does @keyframes freeze?  ⏱️1m
- [ ] Watch the conic-gradient spinner. Does it **spin**, or sit **frozen** except
      when another commit repaints it? (Predicted: frozen — paint is JS-driven.)

### 5.14 Animation — smoothness by eye  ⏱️1m
- [ ] At 50 elements, is the in-canvas animation smooth vs the DOM control? The
      `fps` metric says 60, but judge for micro-stutter.

### 5.16 Accessibility  ⏱️4m
- [ ] DevTools → Elements → **Accessibility** pane: do the drawn headings, labeled
      input, list, and image-alt appear with correct roles?
- [ ] Turn on **VoiceOver** (⌘F5). Navigate the drawn form — are labels announced?
- [ ] Toggle aria-pressed / update the live region — is the change announced?

### 5.17 DevTools inspectability  ⏱️3m
- [ ] Open **React DevTools** — can you find `InspectMe` / `NestedWidget`, and
      view/edit their props & hooks?
- [ ] Chrome **Inspect Element**, click the drawn content — does it select a real
      DOM node?
- [ ] Edit a style in the Elements panel — does the canvas **repaint** to reflect it?

### 6.1 / 6.2 3D feel  ⏱️3m
- [ ] 6.1: bump the counter — does the number update **on the spinning cube**?
- [ ] 6.2: click the colored regions **on the plane** — does the right button id
      fire? Note how far the round-trip works and where it breaks (expected: only
      synthetic region hits; no real caret/focus).

---

## Nice-to-have

- [ ] **5.7** Portal/event-delegation: automated clicks populate the counts, but
      eyeball that the portaled-in button (region B) actually fires `portalClicks`.
- [ ] **5.10** StrictMode: reload with `?strict=1` vs `?strict=0`; watch the
      console for duplicate-listener warnings; confirm `netMounts` stays bounded.
- [ ] **5.11** Concurrent: type fast in the filter — does the input stay
      responsive while the list lags (transition working)? Any tearing?
- [ ] **5.13** Portals/context: after "Open modal", where does the modal render —
      correctly over everything (portaled to body), and does it read the theme?
- [ ] **5.18** Offscreen: `captureElementImage` is **absent in 152** — expect the
      "not supported" state; nothing to test until the API ships it.

---

## After the manual pass
Fill the ⬜/manual rows in `docs/RESULTS.md` and `docs/COMPATIBILITY.md`, then
finalize the verdict. The automated `captures/REPORT.md` covers the rest.
