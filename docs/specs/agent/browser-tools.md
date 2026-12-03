---
kind: spec
id: browser-tools
title: Browser tools
domain: agent
tier: 1
status: active
version: 2
---

# Browser tools

## Intent

The agent operates web pages on this machine by reading each page as text (the accessibility tree with element refs) and clicking or typing by ref, so text-only models can use it, and everything it does shows in the shared visible browser.

## Invariants

- **[loopback-pages-only]** (*NEVER*): `browser_open` never navigates to a host other than `127.0.0.1`, `localhost` or `[::1]`, to a scheme other than http(s), or to the desktop's control ports (CDP, VNC, noVNC); a refused URL is a tool error naming the reason.
- **[browser-screenshot-not-to-model]** (*NEVER*): The image from `browser_screenshot` never reaches the model; the model gets a one-line confirmation and the person gets the image as a `ui://` view in the chat and Live Browser Screenshot tab.

## Anti-Specs

- **[no-browser-in-model-shell]** (*NEVER*): The browser is never driven from a shell the model controls; the tools run in the agent server process and attach to the desktop's Chromium over CDP.
- **[no-separate-headless-browser]** (*NEVER*): The tools never launch their own browser; they use the desktop's visible one, so the person sees every action.

## Acceptance Criteria

- **[five-browser-tools]**: The agent has `browser_open(url)`, `browser_snapshot()`, `browser_click(ref)`, `browser_type(ref, text, submit?)` and `browser_screenshot()`; a URL without a scheme is read as `http://`.
- **[actions-return-fresh-snapshot]**: `browser_open`, `browser_click` and `browser_type` each return the page after the action as `Page: <url>`, `Title: <title>` and the accessibility snapshot, in which actionable elements carry refs like `[ref=e5]`.
- **[snapshot-size-cap]**: A snapshot longer than 12,000 characters is cut at 12,000 and ends with `… (snapshot truncated)`.
- **[type-replaces-text]**: `browser_type` replaces the field's contents rather than appending, and presses Enter only when `submit` is true.

## Oracles

- **[url-allowlist-pins]**: `http://127.0.0.1:7710/` is allowed; `https://example.com`, `http://127.0.0.1:<cdp-port>/json`, `http://127.0.0.1:<desktop-port>/vnc.html`, and `file:///etc/passwd` are refused (`test/server.test.ts` `checkUrl` assertions + `agent/smoke.ts` `url-allowlist`).
- **[smoke-browser-turn]**: Asking to open the demo site, add a task "Ship the browser habitat", mark "Write the onboarding guide" done and show a screenshot runs `browser_open → browser_type → browser_click → browser_screenshot`, and the real page, read over a separate CDP connection, shows the new task and the done task (smoke checks `tool-sequence`, `snapshot-has-refs`, `screenshot-to-person-only`, `page-changed`).
