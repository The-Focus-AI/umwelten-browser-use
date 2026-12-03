---
kind: spec
id: habitat-host
title: Agent host and Workbench shell
domain: agent
tier: 1
status: active
version: 2
---

# Agent host and Workbench shell

## Intent

The agent is a `@umwelten/agent` `DurableAgent` served via `serveAgent()` with the `@umwelten/substrate` Workbench Shell (Chat + custom Live Browser right pane + Traces), host API, and A2A 1.0 endpoint; it picks its model from Mycel and runs offline without keys.

## Invariants

- **[models-through-mycel-only]** (*NEVER*): A live model is never reached with a direct vendor key; live models are `mycel:<id>` through the Mycel Exchange with `MYCEL_API_KEY`.
- **[conversation-survives-restart]** (*EVENTUALLY*): Every user message, model reply and tool result is committed to `agent.sqlite` in the `workDir` data directory (`DurableAgent` via `serveAgent()`), so restarting the agent keeps the conversation.

## Anti-Specs

- **[no-legacy-durable-habitat]** (*NEVER*): The agent server never imports `@umwelten/habitat` or `DurableHabitat`, and never hand-rolls HTTP/chat/A2A/shell plumbing that `DurableAgent` + `serveAgent()` and `@umwelten/substrate` provide.

## Acceptance Criteria

- **[model-selection-order]**: The model is `BROWSER_AGENT_MODEL` when set; otherwise `mycel:z-ai/glm-5.3-flash` when `MYCEL_API_KEY` is set; otherwise an offline scripted demo model (`demo/browser-demo`) that needs no network.
- **[workbench-shell-and-live-browser]**: `GET /` redirects (`302`) to `/shell/`, which mounts `@umwelten/substrate` `workbench-layout`, `chat`, and `traces` alongside the custom right-pane `components/browser-view.js` (`custom:browser-view`, titled `Live Browser`); `browser-view` fetches `/api/desktop` for the noVNC live iframe (`Reload`, `Open in new tab`) and switches to a `Screenshot` tab polling `/api/state` for the latest `ui://(browser|computer)/` capture.
- **[chat-api-and-desktop-endpoints]**: `POST /api/chat` returns `202` (or `400` on missing `text`); `POST /api/chat/new` returns `200` with `{ conversationId }` or `409` while a turn is busy; `GET /api/desktop` returns `{ desktopPort, noVncUrl, baseUrl, cdpUrl, display, size }`; `/health` and `/readyz` report agent health.
- **[state-for-chat-page]**: `GET /api/state` returns the agent metadata (`id`, `name`, `url`, `agentCard`), `model` (`<provider>/<modelId>`), `conversationId`, `busy` flag, `error`, and `messages` transcript with `ui://` views (`mcpSkills` disabled), while startup logs report `browser + computer use` or `browser only`.
- **[loopback-a2a]**: Outside `/api/*` and `/shell/*`, `serveAgent()` serves `/.well-known/agent-card.json` (with `defaultOutputModes` including `text/html`), `/a2a`, and `/a2a/ui/*`, accepting unauthenticated requests from loopback (`allowUnauthenticatedLoopback: true`).

## Oracles

- **[vitest-server-offline]**: `pnpm test` (`test/server.test.ts`, 3/3) verifies `/health`, `302 / -> /shell/`, `/shell/manifest.json` (`workbench-layout`, `chat`, `traces`, `custom:browser-view`), `/shell/custom/browser-view.js`, `/shell/components/{workbench-layout,chat,traces}.js`, `/shell/substrate/index.js`, `/shell/solo/custom:browser-view/`, `/api/desktop`, `/.well-known/agent-card.json`, `/api/chat` -> `/api/state` -> `/api/chat/new` -> `/a2a` `SendMessage`, and `checkUrl` offline without Xvfb.
- **[smoke-chat-turn]**: In `agent/smoke.ts`, a posted chat returns `202` and the turn finishes with no error (smoke checks `chat-accepted`, `turn-finished`, `answer-reports-page`).

## Open Callouts

- The A2A surface relies on `allowUnauthenticatedLoopback: true` with no bearer token on loopback. Exposing the agent beyond loopback would require authentication (see D-9).
