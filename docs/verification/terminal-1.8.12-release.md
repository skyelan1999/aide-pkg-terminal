# Terminal 1.8.12 release verification

- Source base: 9a8d396, plus minimal 320px toolbar padding/font fix.
- npm build: PASS.
- Linux arm64 disposable container source suite: 90/90 PASS.
- macOS Chromium compact layout: PASS at 1440, 1024, 840, 768, 390, 320px; keyboard, disclosure and overlay geometry assertions included.
- macOS Chromium graphical window suite: PASS, including immediate native gesture dispatch while input is pending.
- Initial native macOS full suite: 72/90; 18 failed because Linux-specific and Python relay prerequisites are absent. Linux container was used for the supported runtime.
- Windows physical host: NOT_RUN. Owner requested publication and will test Windows. No Windows pass claimed.
- This plugin does not install the paired Aide host. Independent graphics handoff needs host viewer/window capabilities; fallback remains split pane.

- Extracted release ZIP Linux arm64 suite: 84/84 PASS, loaded only bundled runtime dependencies.

- Rebuilt with clean frozen npm ci; CI confirmed both Linux architectures produce identical archive before host compatibility README clarification.
