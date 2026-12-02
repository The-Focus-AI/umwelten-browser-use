/**
 * Computer use: the model sees the desktop as screenshots and acts with the
 * mouse and keyboard (xdotool) at pixel coordinates on the same X display the
 * live view shows. For things the browser tools can't read: canvas, layout,
 * images, native windows.
 *
 * A native pi-durable extension, not an Umwelten `tool()`, because Umwelten's
 * tool bridge sends the model text only; these results carry an image. Every
 * action returns the screen after it, which the person also sees as a ui:// view.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { defineExtension, defineTool, type Extension, type JsonObject } from "@earendil-works/pi-durable";
import { buildHabitatUIResource } from "@umwelten/habitat";

const run = promisify(execFile);

export interface ComputerOptions {
  /** X display, e.g. ":99". */
  display: string;
  /** Screen size in pixels, e.g. "1280x800". */
  size: string;
}

export function createComputerExtension(options: ComputerOptions): Extension {
  const [width, height] = options.size.split("x").map(Number) as [number, number];
  const env = { ...process.env, DISPLAY: options.display };
  const xdotool = (...args: string[]) => run("xdotool", args, { env, timeout: 10_000 });

  async function screen(note: string) {
    // Let the page react before we look.
    await new Promise((r) => setTimeout(r, 400));
    const { stdout } = await run("import", ["-display", options.display, "-window", "root", "png:-"], {
      encoding: "buffer",
      maxBuffer: 32 * 1024 * 1024,
      timeout: 10_000,
    });
    const data = stdout.toString("base64");
    const view = buildHabitatUIResource({
      uri: `ui://computer/screen-${Date.now().toString(36)}`,
      html: `<img alt="Screen" src="data:image/png;base64,${data}" style="width:100%;display:block">`,
    });
    return {
      output: [
        { type: "text" as const, text: `${note} Screen is ${width}x${height} px; x grows right, y grows down from the top-left corner.` },
        { type: "image" as const, data, mimeType: "image/png" },
      ],
      details: { uiResources: [view as unknown as JsonObject] },
    };
  }

  function point(x: number, y: number): [string, string] {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
      throw new Error(`(${x}, ${y}) is off the ${width}x${height} screen`);
    }
    return [String(x), String(y)];
  }

  const xy = {
    x: { type: "integer", description: "Pixels from the left edge" },
    y: { type: "integer", description: "Pixels from the top edge" },
  } as const;

  return defineExtension({
    name: "computer",
    tools: [
      defineTool({
        name: "computer_screenshot",
        description: "Look at the whole screen. Returns a screenshot image.",
        parameters: { type: "object", additionalProperties: false, properties: {} } as const,
        execute: async () => screen("Current screen."),
      }),
      defineTool({
        name: "computer_click",
        description: "Move the mouse to (x, y) on the latest screenshot and click. Returns the screen after the click.",
        parameters: {
          type: "object",
          additionalProperties: false,
          required: ["x", "y"],
          properties: {
            ...xy,
            button: { type: "string", enum: ["left", "right", "middle"] },
            double: { type: "boolean", description: "Double-click" },
          },
        } as const,
        execute: async (args) => {
          const { x, y, button, double } = args as { x: number; y: number; button?: string; double?: boolean };
          const b = { left: "1", middle: "2", right: "3" }[button ?? "left"] ?? "1";
          await xdotool("mousemove", "--sync", ...point(x, y), "click", ...(double ? ["--repeat", "2"] : []), b);
          return screen(`Clicked ${button ?? "left"} at (${x}, ${y}).`);
        },
      }),
      defineTool({
        name: "computer_type",
        description: "Type text with the keyboard into whatever has focus (click a field first). Returns the screen after.",
        parameters: {
          type: "object",
          additionalProperties: false,
          required: ["text"],
          properties: { text: { type: "string" } },
        } as const,
        execute: async (args) => {
          const { text } = args as { text: string };
          await xdotool("type", "--delay", "15", "--", text);
          return screen(`Typed ${JSON.stringify(text)}.`);
        },
      }),
      defineTool({
        name: "computer_key",
        description: 'Press a key or chord, in xdotool names: "Return", "Tab", "Escape", "BackSpace", "ctrl+a", "Page_Down". Returns the screen after.',
        parameters: {
          type: "object",
          additionalProperties: false,
          required: ["keys"],
          properties: { keys: { type: "string" } },
        } as const,
        execute: async (args) => {
          const { keys } = args as { keys: string };
          if (!/^[A-Za-z0-9_+]+$/.test(keys)) throw new Error(`Not an xdotool key name: ${keys}`);
          await xdotool("key", "--", keys);
          return screen(`Pressed ${keys}.`);
        },
      }),
      defineTool({
        name: "computer_scroll",
        description: "Scroll with the mouse wheel at (x, y). Returns the screen after.",
        parameters: {
          type: "object",
          additionalProperties: false,
          required: ["x", "y", "direction"],
          properties: {
            ...xy,
            direction: { type: "string", enum: ["up", "down"] },
            amount: { type: "integer", description: "Wheel steps, default 5" },
          },
        } as const,
        execute: async (args) => {
          const { x, y, direction, amount } = args as { x: number; y: number; direction: "up" | "down"; amount?: number };
          const steps = String(Math.min(Math.max(amount ?? 5, 1), 30));
          await xdotool("mousemove", "--sync", ...point(x, y), "click", "--repeat", steps, direction === "up" ? "4" : "5");
          return screen(`Scrolled ${direction} ${steps} at (${x}, ${y}).`);
        },
      }),
    ],
  });
}
