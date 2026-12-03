# Umwelten browser-use agent

An Umwelten `DurableAgent` (`@umwelten/agent`, served via `serveAgent()`) that operates local web apps in a **visible** Chromium, which you watch live right inside the Umwelten Workbench Shell.

```
Xvfb :99 → openbox → Chromium (CDP 127.0.0.1:9222) → x11vnc → noVNC :6080
                                                                  ▲
agent/server.ts (:7702) — Workbench Shell (/shell/) ──────────────┘
  ├── Center: Chat
  └── Right Pane: Live Browser (components/browser-view.js) & Traces & Audit
```

- **Workbench Shell (`http://127.0.0.1:7702/shell/`)**: Opening `:7702/` redirects to `/shell/`, mounting `workbench-layout`, `chat` in the center stage, and `Live Browser` (`components/browser-view.js`, showing the live noVNC desktop iframe and captured screenshots) + `traces` in the right pane.
- **Standalone chat (`http://127.0.0.1:7700`)**: `scripts/chat` still runs Umwelten's standalone chat UI pointed at `:7702`.
- **Browser tools (`agent/browser.ts`)**: The model sees pages as Playwright accessibility snapshots with element refs, so text-only models work. Screenshots go to the person as `ui://` views (`buildAgentUIResource`), never to the model.
- **Computer use (`agent/computer.ts`)**: `computer_screenshot` gives the model the whole screen as an image, and `computer_click` / `computer_type` / `computer_key` / `computer_scroll` act with xdotool at pixel coordinates, each returning the screen after. It is offered only to models whose Mycel catalog entry has `image-input`; today that is `z-ai/glm-5.3-flash`. DeepSeek V4.1 Flash gets the browser tools only.
- The agent can open only `127.0.0.1` / `localhost`, never the CDP/VNC ports. Chromium itself resolves only localhost.
- Umwelten (`@umwelten/agent`, `@umwelten/pi`, `@umwelten/substrate`) runs from a checkout at `UMWELTEN_REV` (`scripts/umwelten-vendor`), reusing a matching sibling `../umwelten` checkout if present or cloning into `var/vendor/umwelten`.

## Run

```bash
devenv up                      # desktop, demo-site (:7710), agent + shell (:7702), chat (:7700)
devenv test                    # browser drills with the offline model (own display + CDP port)
pnpm test                      # offline vitest integration tests (no Xvfb required)
pnpm typecheck                 # TypeScript check against @umwelten/agent & @umwelten/pi
MYCEL_API_KEY=… devenv up      # GLM-5.3-Flash on Mycel, with computer use
BROWSER_AGENT_MODEL=mycel:deepseek/deepseek-v4.1-flash devenv up   # any other Mycel model
```

Open `http://127.0.0.1:7702/shell/` for the Workbench Shell (Chat + Live Browser + Traces).

In an Amp orb, `amp orb services ensure` starts the same processes from `.amp/services.yaml` and prints portals for **Browser habitat chat** and **Browser live view** (noVNC, view-only).

Try: *Open http://127.0.0.1:7710/, add a task "Ship the browser habitat", mark "Write the onboarding guide" done, and show me a screenshot.*

## Specs

Specs and decisions live in [`docs/`](docs/INDEX.md), maintained with the `spec-distill`, `spec-verify` and `spec-view` skills in `.agents/skills/` (from The-Focus-AI/session-spec-verify, pinned in `skills-lock.json`).

## License

MIT, see [LICENSE](LICENSE).
