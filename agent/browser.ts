/**
 * Browser tools for the habitat, driving the desktop's visible Chromium over CDP.
 *
 * The tools run in the habitat process (not in a model-controlled shell) and
 * connect to the Chromium that `scripts/desktop` started, so everything the
 * agent does shows in the noVNC live view. The model sees the page as a
 * Playwright accessibility snapshot with element refs (`[ref=e3]`) and acts on
 * those refs, which works with text-only models; `browser_screenshot` is shown
 * to the person as a ui:// view and never sent to the model.
 *
 * Only loopback URLs are allowed, minus the desktop's own control ports, and
 * Chromium itself resolves nothing but localhost (scripts/desktop).
 */
import { buildHabitatUIResource, withUIResources } from "@umwelten/habitat";
import { tool } from "@umwelten/pi";
import { chromium, type Browser, type Page } from "playwright-core";
import { z } from "zod";

export interface BrowserOptions {
  /** CDP endpoint of the desktop's Chromium, e.g. http://127.0.0.1:9222. */
  cdpUrl: string;
  /** Ports on 127.0.0.1 the agent may never open (CDP, VNC, noVNC). */
  blockedPorts: number[];
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** Keep each snapshot small enough for a cheap model's context. */
const MAX_SNAPSHOT = 12_000;

export function checkUrl(raw: string, blockedPorts: number[]): URL {
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`);
  } catch {
    throw new Error(`Not a URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`Only http(s) URLs are allowed, not ${url.protocol}`);
  if (!LOOPBACK.has(url.hostname)) throw new Error(`Only pages on this machine (127.0.0.1 / localhost) are allowed, not ${url.hostname}`);
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  if (blockedPorts.includes(port)) throw new Error(`Port ${port} is the desktop's control port and is off limits`);
  return url;
}

export function createBrowserTools(options: BrowserOptions) {
  let browser: Browser | undefined;

  async function page(): Promise<Page> {
    if (!browser?.isConnected()) browser = await chromium.connectOverCDP(options.cdpUrl);
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const pages = context.pages();
    const current = pages.at(-1) ?? (await context.newPage());
    await current.bringToFront();
    return current;
  }

  async function snapshot(p: Page): Promise<string> {
    const tree = await p.ariaSnapshot({ mode: "ai", timeout: 10_000 });
    const text = `Page: ${p.url()}\nTitle: ${await p.title()}\n\n${tree}`;
    return text.length > MAX_SNAPSHOT ? `${text.slice(0, MAX_SNAPSHOT)}\n… (snapshot truncated)` : text;
  }

  const tools = {
    browser_open: tool({
      description:
        "Open a URL in the shared browser (pages on this machine only, e.g. http://127.0.0.1:7710/). Returns the page's accessibility snapshot with element refs.",
      inputSchema: z.object({ url: z.string().describe("http://127.0.0.1:<port>/path") }),
      execute: async ({ url }: { url: string }) => {
        const target = checkUrl(url, options.blockedPorts);
        const p = await page();
        await p.goto(target.toString(), { waitUntil: "domcontentloaded", timeout: 15_000 });
        return snapshot(p);
      },
    }),
    browser_snapshot: tool({
      description: "Read the current page as an accessibility snapshot. Elements you can act on carry refs like [ref=e3].",
      inputSchema: z.object({}),
      execute: async () => snapshot(await page()),
    }),
    browser_click: tool({
      description: "Click the element with this ref from the latest snapshot. Returns the new snapshot.",
      inputSchema: z.object({ ref: z.string().describe("Element ref from the snapshot, such as e3") }),
      execute: async ({ ref }: { ref: string }) => {
        const p = await page();
        await p.getByRef(ref).click({ timeout: 5_000 });
        await p.waitForLoadState("domcontentloaded");
        return snapshot(p);
      },
    }),
    browser_type: tool({
      description: "Replace the text in the input with this ref, optionally pressing Enter. Returns the new snapshot.",
      inputSchema: z.object({
        ref: z.string().describe("Element ref from the snapshot, such as e5"),
        text: z.string(),
        submit: z.boolean().optional().describe("Press Enter after typing"),
      }),
      execute: async ({ ref, text, submit }: { ref: string; text: string; submit?: boolean }) => {
        const p = await page();
        const field = p.getByRef(ref);
        await field.fill(text, { timeout: 5_000 });
        if (submit) await field.press("Enter");
        await p.waitForLoadState("domcontentloaded");
        return snapshot(p);
      },
    }),
    browser_screenshot: tool({
      description: "Show the person a screenshot of the current page. You get only a one-line confirmation, not the image.",
      inputSchema: z.object({}),
      execute: async () => {
        const p = await page();
        const png = (await p.screenshot({ type: "png" })).toString("base64");
        const id = Date.now().toString(36);
        return withUIResources({ summary: `Showed the person a screenshot of ${p.url()}.` }, [
          buildHabitatUIResource({
            uri: `ui://browser/screenshot-${id}`,
            html: `<img alt="Screenshot of ${p.url()}" src="data:image/png;base64,${png}" style="width:100%;display:block">`,
          }),
        ]);
      },
    }),
  };

  return {
    tools,
    async close(): Promise<void> {
      // Disconnect only; the desktop's Chromium keeps running for the next turn.
      await browser?.close().catch(() => {});
      browser = undefined;
    },
  };
}
