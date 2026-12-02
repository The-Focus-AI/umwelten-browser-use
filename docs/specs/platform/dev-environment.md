---
kind: spec
id: dev-environment
title: Dev environment and orb setup
domain: platform
tier: 2
status: active
version: 1
---

# Dev environment and orb setup

## Intent

One `devenv up` runs the whole system (desktop, demo site, agent, chat) from pinned Nix packages, `devenv test` proves it offline, and an Amp orb runs the same processes with portals for the chat and the watch view.

## Acceptance Criteria

- **[four-processes]**: `devenv up` starts `desktop` (watch view :6080), `demo-site` (:7710), `agent` (:7702) and `chat` (:7700); none of them start under `devenv test`.
- **[offline-test-suite]**: `devenv test` runs `agent/smoke.ts` with the offline model on its own display, CDP port and site port, prints one PASS/FAIL line per drill and fails on any FAIL.
- **[umwelten-from-pinned-checkout]**: Umwelten's TypeScript sources run from a checkout at `UMWELTEN_REV` under `var/vendor/umwelten`, installed with Umwelten's own pinned package manager, with `agent/node_modules` linked to it; re-running the vendor step at the same commit does nothing.
- **[orb-portals]**: In an orb, `amp orb services ensure` runs each process inside `devenv shell` from `.amp/services.yaml` and gives portals only for the chat page and the view-only watch page.

## World Assumptions

- **[mycel-catalog-image-input]**: Mycel's `GET /v1/models` lists `image-input` in a model's `capabilities` when it takes images; on 2026-12-01 only `z-ai/glm-5.3-flash` did (DeepSeek V4.1 Flash and Claude Opus 5.5 did not). Breakage symptom: the chat header says "browser only" for a model known to see images, or a model errors on image tool results.
- **[umwelten-packages-private]**: `@umwelten/habitat` and `@umwelten/pi` are private workspace packages, so they come from the source checkout, not npm. Breakage symptom: `scripts/umwelten-vendor` install fails or imports of `@umwelten/*` do not resolve.
- **[playwright-ai-snapshot-api]**: playwright-core 1.65.1 provides `page.ariaSnapshot({ mode: "ai" })` with `[ref=…]` refs and `page.getByRef(ref)`. Breakage symptom: smoke check `snapshot-has-refs` fails.

## Oracles

- **[devenv-test-green]**: `devenv test` exits 0 with every smoke line PASS (11 drills at version 1).
