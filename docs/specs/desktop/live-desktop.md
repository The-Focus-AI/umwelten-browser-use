---
kind: spec
id: live-desktop
title: Live desktop and watch view
domain: desktop
tier: 1
status: active
version: 2
---

# Live desktop and watch view

## Intent

The agent works in one real, visible browser on a virtual screen, and a person can watch that same screen live from their own browser without their mouse fighting the agent's.

## Invariants

- **[control-ports-loopback-only]** (*NEVER*): The browser's remote-control port (CDP, default 9222) and the raw VNC port (default 5900) never listen beyond 127.0.0.1 and never get a portal or public URL; CDP is full control of the browser.
- **[browser-resolves-only-localhost]** (*NEVER*): The desktop's Chromium never resolves a host name other than localhost / 127.0.0.1, so a link on a page cannot take the browser onto the internet.

## Anti-Specs

- **[no-credentials-in-browser-profile]** (*NEVER*): The browser profile never holds saved sign-ins, synced accounts or stored passwords; it is runtime state under `var/browser/`, ignored by git.

## Acceptance Criteria

- **[one-screen-at-fixed-size]**: The desktop is one X display (default `:99`) at a fixed size (default 1280×800), with a window manager and a headed Chromium filling the screen, opening the demo site on start.
- **[watch-view-in-a-web-page]**: The screen is served as a web page on port 6080 (noVNC); `/api/desktop` returns `http://127.0.0.1:<desktopPort>/vnc.html?autoconnect=1&view_only=1&resize=scale` for the Workbench `Live Browser` pane and shared portal link, and dropping `view_only=1` lets a person take over the mouse and keyboard.
- **[restart-after-crash]**: Starting the desktop again after an unclean stop works without manual cleanup (stale X lock files and Chromium profile locks are cleared).
- **[headless-mode-for-drills]**: `scripts/desktop --no-vnc` starts only the screen, window manager and browser, on a display and CDP port given by the environment, so drills can run next to a live desktop.

## Oracles

- **[smoke-desktop-starts]**: `devenv test` (task `browser-habitat:smoke`) starts its own Xvfb desktop on a spare display and CDP port and every drill reaches the browser over CDP (requires Linux/Nix Xvfb; not available natively on macOS).

## Implementation Notes

- Chromium from nixpkgs runs with `--no-sandbox --disable-dev-shm-usage` inside the orb microVM; it has no setuid sandbox helper there.
- Fonts come from `noto-fonts` and `dejavu_fonts` through `FONTCONFIG_FILE`; without them screenshots show empty boxes.
