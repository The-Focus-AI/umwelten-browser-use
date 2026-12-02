/**
 * Browser drills with the offline demo model. Starts its own desktop (no VNC)
 * on a spare display and CDP port, its own demo site and agent, then prints one
 * PASS/FAIL line per check and exits 1 on any failure.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { checkUrl } from "./browser.js";
import { startAgent } from "./server.js";

const root = process.env.BROWSER_HABITAT_ROOT ?? join(import.meta.dirname, "..");

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
}

async function waitFor(check: () => Promise<boolean>, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("timed out");
}

const results: Array<[string, boolean, string]> = [];
const check = (name: string, ok: boolean, detail = ""): void => void results.push([name, ok, detail]);

const scratch = mkdtempSync(join(tmpdir(), "browser-smoke-"));
const procs: ChildProcess[] = [];
let agent: Awaited<ReturnType<typeof startAgent>> | undefined;
try {
  const [cdp, site] = [await freePort(), await freePort()];
  const display = `:${100 + (process.pid % 400)}`;
  procs.push(spawn("node", [join(root, "site/serve.mjs"), String(site)], { stdio: "ignore" }));
  procs.push(
    spawn(join(root, "scripts/desktop"), ["--no-vnc"], {
      stdio: "ignore",
      env: { ...process.env, DESKTOP_DISPLAY: display, CDP_PORT: String(cdp), BROWSER_PROFILE_DIR: join(scratch, "profile"), BROWSER_START_URL: "about:blank" },
    }),
  );
  const cdpUrl = `http://127.0.0.1:${cdp}`;
  const siteUrl = `http://127.0.0.1:${site}/`;
  await waitFor(async () => (await fetch(`${cdpUrl}/json/version`)).ok, 30_000);
  await waitFor(async () => (await fetch(siteUrl)).ok, 10_000);

  agent = await startAgent({ port: 0, cdpUrl, siteUrl, display, size: "1280x800" });
  const ask = `Open ${siteUrl}, add a task "Ship the browser habitat", mark "Write the onboarding guide" done, and show me a screenshot.`;
  const posted = await fetch(`${agent.url}/api/chat`, { method: "POST", body: JSON.stringify({ text: ask }) });
  check("chat-accepted", posted.status === 202, `HTTP ${posted.status}`);
  let state: { busy: boolean; error?: string } = { busy: true };
  await waitFor(async () => {
    state = (await (await fetch(`${agent!.url}/api/state`)).json()) as typeof state;
    return !state.busy;
  }, 60_000);
  check("turn-finished", !state.error, state.error ?? "");

  const transcript = await agent.transcript();
  const tools = transcript.filter((m) => m.role === "tool");
  const order = tools.map((m) => m.toolName).join(" → ");
  check(
    "tool-sequence",
    order === "browser_open → browser_type → browser_click → browser_screenshot" && tools.every((t) => !t.isError),
    order,
  );
  check("snapshot-has-refs", /\[ref=e\d+\]/.test(tools[0]?.text ?? ""), "browser_open returned an aria snapshot with refs");
  const shot = tools.find((t) => t.toolName === "browser_screenshot");
  check(
    "screenshot-to-person-only",
    (shot?.ui?.length ?? 0) === 1 && !(shot?.text ?? "").includes("base64"),
    "PNG goes to the person as a ui:// view, not to the model",
  );
  const answer = transcript.filter((m) => m.role === "assistant").at(-1)?.text ?? "";
  check("answer-reports-page", answer.includes("2 open, 1 done") === false && answer.includes("1 open, 2 done"), answer.slice(0, 120));

  // The real page, read independently of the agent.
  const viewer = await chromium.connectOverCDP(cdpUrl);
  const page = viewer.contexts()[0]!.pages().at(-1)!;
  const items = await page.locator("li span").allTextContents();
  const done = await page.locator("li.done span").allTextContents();
  check(
    "page-changed",
    items.includes("Ship the browser habitat") && done.includes("Write the onboarding guide") && !done.includes("Ship the browser habitat"),
    `tasks=${JSON.stringify(items)} done=${JSON.stringify(done)}`,
  );

  // Computer use, turn 2: the model gets the screen as an image.
  await fetch(`${agent.url}/api/chat`, { method: "POST", body: JSON.stringify({ text: "Look at the screen." }) });
  await waitFor(async () => !((await (await fetch(`${agent!.url}/api/state`)).json()) as { busy: boolean }).busy, 30_000);
  const screenTool = (await agent.transcript()).filter((m) => m.toolName === "computer_screenshot").at(-1);
  check(
    "model-sees-screen",
    screenTool?.images === 1 && /1280x800/.test(screenTool.text) && (screenTool.ui?.length ?? 0) === 1,
    `images to model: ${screenTool?.images ?? 0}`,
  );

  // Turn 3: computer use drives the page by pixels. Find the "New task" field's
  // screen position independently (viewport box + window chrome offset), then
  // click it, type and press Enter as the model would.
  const pos = await page.evaluate(() => {
    const r = document.getElementById("title")!.getBoundingClientRect();
    return {
      x: Math.round(window.screenX + r.left + r.width / 2),
      y: Math.round(window.screenY + (window.outerHeight - window.innerHeight) + r.top + r.height / 2),
    };
  });
  const before = (await agent.transcript()).length;
  const ask2 = `computer: click ${pos.x},${pos.y} then type "Typed by the mouse and keyboard" and press Return`;
  await fetch(`${agent.url}/api/chat`, { method: "POST", body: JSON.stringify({ text: ask2 }) });
  await waitFor(async () => !((await (await fetch(`${agent!.url}/api/state`)).json()) as { busy: boolean }).busy, 30_000);
  const used = (await agent.transcript()).slice(before).filter((m) => m.role === "tool");
  const typed = (await page.locator("li span").allTextContents()).includes("Typed by the mouse and keyboard");
  check(
    "computer-clicks-and-types",
    typed && used.map((m) => m.toolName).join(" → ") === "computer_click → computer_type → computer_key" && used.every((m) => m.images === 1),
    `${used.map((m) => m.toolName).join(" → ")}; task added by pixels: ${typed}`,
  );
  check(
    "computer-rejects-offscreen",
    await (async () => {
      const t = (await agent!.transcript()).length;
      await fetch(`${agent!.url}/api/chat`, { method: "POST", body: JSON.stringify({ text: "computer: click 5000,10" }) });
      await waitFor(async () => !((await (await fetch(`${agent!.url}/api/state`)).json()) as { busy: boolean }).busy, 30_000);
      return (await agent!.transcript()).slice(t).some((m) => m.toolName === "computer_click" && m.isError);
    })(),
    "click at (5000, 10) is refused",
  );
  await viewer.close();

  const refused = (u: string): boolean => {
    try {
      checkUrl(u, [cdp]);
      return false;
    } catch {
      return true;
    }
  };
  check(
    "url-allowlist",
    refused("https://example.com") && refused(`http://127.0.0.1:${cdp}/json`) && refused("file:///etc/passwd") && !refused(siteUrl),
    "internet, CDP port and file: refused; local site allowed",
  );
} catch (error) {
  check("drill-ran", false, error instanceof Error ? error.message : String(error));
} finally {
  await agent?.close().catch(() => {});
  for (const p of procs) p.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  rmSync(scratch, { recursive: true, force: true });
}

for (const [name, ok, detail] of results) console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
