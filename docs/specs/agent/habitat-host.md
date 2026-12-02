---
kind: spec
id: habitat-host
title: Habitat agent and chat
domain: agent
tier: 1
status: active
version: 1
---

# Habitat agent and chat

## Intent

The agent is a durable Umwelten habitat that a person talks to through Umwelten's chat page and other agents reach over A2A; it picks its model from Mycel and runs offline without keys.

## Invariants

- **[models-through-mycel-only]** (*NEVER*): A live model is never reached with a direct vendor key; live models are `mycel:<id>` through the Mycel Exchange with `MYCEL_API_KEY`.
- **[conversation-survives-restart]** (*EVENTUALLY*): Every user message, model reply and tool result is committed to `habitat.sqlite` in the data directory, so restarting the agent keeps the conversation.

## Acceptance Criteria

- **[model-selection-order]**: The model is `BROWSER_AGENT_MODEL` when set; otherwise `mycel:z-ai/glm-5.3-flash` when `MYCEL_API_KEY` is set; otherwise an offline scripted demo model that needs no network.
- **[chat-api-statuses]**: `POST /api/chat` returns 202 and runs the turn in the background, or 409 while a turn is running; `POST /api/chat/new` returns 200 with a new conversation id, or 409 while busy; unknown `/api/*` paths return 404 and request errors 400.
- **[state-for-chat-page]**: `GET /api/state` returns the agent name, the model label with "browser + computer use" or "browser only (model takes no images)", busy flag, last error, and the transcript with each tool result's image count and `ui://` views, in the shape Umwelten's chat page reads (no MCP sources).
- **[loopback-a2a]**: Outside `/api/*`, the agent serves its A2A card and `/a2a` endpoint, accepting unauthenticated requests only from loopback, with `ui://` views carried as artifacts.

## Oracles

- **[smoke-chat-turn]**: A posted chat returns 202 and the turn finishes with no error (smoke checks `chat-accepted`, `turn-finished`, `answer-reports-page`).

## Open Callouts

- The A2A surface has no bearer token; it relies on loopback-only access. Exposing the agent beyond loopback would need one (see D-9).
