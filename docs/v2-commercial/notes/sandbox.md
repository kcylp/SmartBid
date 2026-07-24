# Electron Sandbox Decision (M0 B1)

Date: 2026-07-24

Both application windows use the correct primary boundary settings in `electron/main.cjs`:

- `contextIsolation: true`
- `nodeIntegration: false`
- `preload` resolved to the application-owned `electron/preload.cjs`

`sandbox` remains `false` for M0. The approved C1 decision requires the CommonJS preload to load the canonical local `shared/ipc-channels.json` directly. Electron sandboxed preload scripts only receive a restricted `require` and cannot load arbitrary local files, so enabling sandbox without bundling/restructuring preload would break the mandated single-source channel design and the existing bridge.

This is a documented compatibility exception, not permission to weaken the other boundaries. Renderer code must continue to use `window.citichic`; no Node globals or raw `ipcRenderer` may be exposed.
