---
kind: spec
id: computer-use
title: Computer use
domain: agent
tier: 1
status: active
version: 1
---

# Computer use

## Intent

A model that can see images can look at the whole screen and use the mouse and keyboard at pixel positions, for things the page text cannot show (how something looks, canvas, images, layout), while the person watches the same screen.

## Invariants

- **[vision-models-only]** (*NEVER*): The computer tools are never offered to a model that does not take image input; such a model gets the browser tools only and its instructions do not mention the computer tools.
- **[actions-stay-on-screen]** (*NEVER*): A click or scroll outside the screen (non-integer, negative, or at or beyond the width or height) is never performed; it is a tool error.

## Acceptance Criteria

- **[five-computer-tools]**: Vision models get `computer_screenshot()`, `computer_click(x, y, button?, double?)`, `computer_type(text)`, `computer_key(keys)` and `computer_scroll(x, y, direction, amount?)`.
- **[every-action-returns-screen]**: Every computer tool returns the screen after the action as an image to the model, with text giving the screen size and that x grows right and y grows down from the top-left; the person sees the same image as a `ui://` view.
- **[key-names-checked]**: `computer_key` accepts only xdotool key names and chords made of letters, digits, `_` and `+` (such as `Return` or `ctrl+a`); anything else is a tool error.
- **[scroll-amount-bounds]**: `computer_scroll` scrolls 5 wheel steps by default, clamped to 1–30.

## Oracles

- **[smoke-model-sees-screen]**: "Look at the screen." makes the demo model call `computer_screenshot`, and the result carries exactly one image and the text `1280x800` (smoke check `model-sees-screen`).
- **[smoke-pixel-task]**: A scripted click at the New task field's screen position, typing "Typed by the mouse and keyboard" and pressing Return adds that task to the page, each step returning one image (smoke check `computer-clicks-and-types`).
- **[smoke-offscreen-refused]**: A click at (5000, 10) is a tool error (smoke check `computer-rejects-offscreen`).
- **[live-glm-pixel-task]**: Live run on 2026-12-01 with `mycel:z-ai/glm-5.3-flash`: using only computer tools it read the task list correctly from a screenshot, clicked (586, 284) into the New task field, typed "Added by looking", pressed Return, and the page then read `2 open, 1 done`.

## Implementation Notes

- The tools are a native pi-durable extension, not an Umwelten `tool()`: Umwelten's tool bridge sends the model text only, and these results must carry an image.
- Screens are captured with ImageMagick `import -window root` on the desktop display after a 400 ms settle; input goes through `xdotool`.
