# Spec Verification Run — `2026-12-03T15-14-07Z_841cb0c`

- **Git SHA**: `841cb0ce33c1ccd28f04fd4fc92d10b7c5b9884c` (`main`, Wave 3C migration)
- **Mode**: Passive Mode 1 audit + isolated Mode 2 `mktemp -d` SQLite/API probe + `mktemp -d` Cold-Rebuild Sufficiency Audit (`--bundle`)
- **Environment**: macOS (`Darwin`), Node.js + `pnpm`, sibling `../umwelten` checkout at `7ca407c341a772272d36a88da84516f2032b94bd` (`Xvfb`, `chromium`, `xdotool` not installed on macOS)

## Verdict Summary (47 Effective Rules)

| Verdict | Count |
|---|---:|
| `pass` | 38 |
| `inconclusive` | 9 |
| `fail` | 0 |
| `waived` | 0 |

### Tier Breakdown

| Tier | Pass | Inconclusive | Fail | Waived | Total |
|---|---:|---:|---:|---:|---:|
| Tier 0 (`invariant`, `anti_spec`) | 12 | 0 | 0 | 0 | 12 |
| Tier 1 (`criterion`, `oracle`) | 19 | 7 | 0 | 0 | 26 |
| Tier 2 (`criterion`, `assumption`, `oracle`) | 7 | 2 | 0 | 0 | 9 |
| **Total** | **38** | **9** | **0** | **0** | **47** |

## Deterministic Checks Executed

- `pnpm typecheck` (`tsc --noEmit -p tsconfig.json`): exit 0
- `pnpm test` (`vitest run --reporter=verbose` on `test/server.test.ts`): `3/3` passed
- Isolated `mktemp -d` ESM persistence & API probe: `badChatStatus=400`, `readyzStatus=200`, `model="demo/browser-demo"`, `<dataDir>/agent.sqlite` created (`sqliteExists=true`), `persistedEntries=4` after restart
- `scripts/umwelten-vendor`: idempotent against `UMWELTEN_REV=7ca407c341a772272d36a88da84516f2032b94bd`, symlinked `agent/node_modules` and `test/node_modules`
- Legacy import grep (`rg -n "DurableHabitat|@umwelten/habitat"`): 0 matches in code/config (`agent/`, `components/`, `scripts/`, `test/`, `package.json`, `devenv.nix`, `tsconfig.json`)
- Cold-Rebuild Sufficiency Audit (`mktemp -d` with `cp -R docs`): `validate` PASS, `bundle` generated 288 lines (`SPEC_BUNDLE.md`)

## Non-Pass (`inconclusive`) Rules & Proposals

1. `agent/browser-tools#smoke-browser-turn` (Tier 1): Run `devenv test` (`scripts/smoke`) on Linux/Nix with Xvfb and Chromium.
2. `agent/computer-use#smoke-model-sees-screen` (Tier 1): Run `devenv test` (`scripts/smoke`) on Linux/Nix with Xvfb.
3. `agent/computer-use#smoke-pixel-task` (Tier 1): Run `devenv test` (`scripts/smoke`) on Linux/Nix with Xvfb, Chromium, and xdotool.
4. `agent/computer-use#smoke-offscreen-refused` (Tier 1): Run `devenv test` (`scripts/smoke`) on Linux/Nix with Xvfb.
5. `agent/computer-use#live-glm-pixel-task` (Tier 1): Re-verify on Linux/Nix orb with `MYCEL_API_KEY` when testing live vision model runs.
6. `agent/habitat-host#smoke-chat-turn` (Tier 1): Run `devenv test` (`scripts/smoke`) on Linux/Nix with Xvfb.
7. `desktop/live-desktop#smoke-desktop-starts` (Tier 1): Run `devenv test` on Linux/Nix to verify live Xvfb + Chromium CDP startup.
8. `platform/dev-environment#mycel-catalog-image-input` (Tier 2): Verify against live Mycel `/v1/models` when `MYCEL_API_KEY` is configured.
9. `platform/dev-environment#devenv-test-green` (Tier 2): Run `devenv test` on Linux/Nix to execute the 11 `agent/smoke.ts` drills.
