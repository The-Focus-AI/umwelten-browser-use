# Umwelten browser-use habitat

An Umwelten `DurableHabitat` that operates local web apps in a **visible** Chromium, which you watch live in your own browser.

```
Xvfb :99 → openbox → Chromium (CDP 127.0.0.1:9222) → x11vnc → noVNC :6080   ← you watch here
                          ▲
agent/server.ts (habitat, :7702) — browser_open / snapshot / click / type / screenshot over CDP
                          ▲
Umwelten chat page (:7700)                                                   ← you talk here
```

- The model sees pages as Playwright accessibility snapshots with element refs, so text-only models work. Screenshots go to the person as `ui://` views, never to the model.
- **Computer use** (`agent/computer.ts`): `computer_screenshot` gives the model the whole screen as an image, and `computer_click` / `computer_type` / `computer_key` / `computer_scroll` act with xdotool at pixel coordinates, each returning the screen after. It is offered only to models whose Mycel catalog entry has `image-input`; today that is `z-ai/glm-5.3-flash`. DeepSeek V4.1 Flash gets the browser tools only.
- The agent can open only `127.0.0.1` / `localhost`, never the CDP/VNC ports. Chromium itself resolves only localhost.
- Umwelten runs from a checkout at `UMWELTEN_REV` (`scripts/umwelten-vendor`), as in the Engineering Habitat.

## Run

```bash
devenv up                      # desktop, demo-site (:7710), agent, chat
devenv test                    # browser drills with the offline model (own display + CDP port)
MYCEL_API_KEY=… devenv up      # GLM-5.3-Flash on Mycel, with computer use
BROWSER_AGENT_MODEL=mycel:deepseek/deepseek-v4.1-flash devenv up   # any other Mycel model
```

In an Amp orb, `amp orb services ensure` starts the same processes from `.amp/services.yaml` and prints two portals: **Browser habitat chat** and **Browser live view** (noVNC, view-only).

Try: *Open http://127.0.0.1:7710/, add a task "Ship the browser habitat", mark "Write the onboarding guide" done, and show me a screenshot.*

## Specs

Specs and decisions live in [`docs/`](docs/INDEX.md), maintained with the `spec-distill`, `spec-verify` and `spec-view` skills in `.agents/skills/` (from The-Focus-AI/session-spec-verify, pinned in `skills-lock.json`).

## License

MIT, see [LICENSE](LICENSE).
