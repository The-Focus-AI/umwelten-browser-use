import { afterEach, describe, expect, it } from "vitest";
import { checkUrl } from "../agent/browser.js";
import { startAgent } from "../agent/server.js";

async function waitFor(fn: () => Promise<boolean>, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Timed out waiting for condition");
}

describe("umwelten-browser-use server (offline, no Xvfb required)", () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (closers.length > 0) {
      await closers.pop()!().catch(() => {});
    }
  });

  it("serves /health, /shell/ Workbench manifest, custom browser-view.js, /api/desktop, and A2A card", async () => {
    const agent = await startAgent({
      port: 0,
      desktopPort: 16080,
      cdpUrl: "http://127.0.0.1:19222",
      siteUrl: "http://127.0.0.1:17710/",
      display: ":99",
      size: "1280x800",
    });
    closers.push(() => agent.close());

    expect(agent.modelLabel).toBe("demo/browser-demo");
    expect(agent.vision).toBe(true);

    // /health
    const healthRes = await fetch(`${agent.url}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { status: string; id: string; name: string };
    expect(health.status).toBe("ok");
    expect(health.id).toBe("browser-agent");

    // / redirects to /shell/
    const rootRes = await fetch(`${agent.url}/`, { redirect: "manual" });
    expect(rootRes.status).toBe(302);
    expect(rootRes.headers.get("location")).toBe("/shell/");

    // /shell/ HTML & manifest
    const shellRes = await fetch(`${agent.url}/shell/`);
    expect(shellRes.status).toBe(200);
    expect(await shellRes.text()).toContain("shell.js");

    const manifestRes = await fetch(`${agent.url}/shell/manifest.json`);
    expect(manifestRes.status).toBe(200);
    const manifest = (await manifestRes.json()) as {
      entries: Array<{ id: string; url: string }>;
    };
    const ids = manifest.entries.map((e) => e.id);
    expect(ids).toContain("workbench-layout");
    expect(ids).toContain("chat");
    expect(ids).toContain("traces");
    expect(ids).toContain("custom:browser-view");
    const bvEntry = manifest.entries.find((e) => e.id === "custom:browser-view");
    expect(bvEntry?.url).toBe("./custom/browser-view.js");

    // /shell/custom/browser-view.js
    const bvRes = await fetch(`${agent.url}/shell/custom/browser-view.js`);
    expect(bvRes.status).toBe(200);
    const bvSource = await bvRes.text();
    expect(bvSource).toContain("Live Browser");
    expect(bvSource).toContain("/api/desktop");
    expect(bvSource).toContain('serviceKey("shell:workbench")');

    // Built-in substrate & shell components
    for (const path of [
      "/shell/substrate/index.js",
      "/shell/components/workbench-layout.js",
      "/shell/components/chat.js",
      "/shell/components/traces.js",
      "/shell/solo/custom:browser-view/",
    ]) {
      const r = await fetch(`${agent.url}${path}`);
      expect(r.status, `GET ${path}`).toBe(200);
    }

    // /api/desktop
    const desktopRes = await fetch(`${agent.url}/api/desktop`);
    expect(desktopRes.status).toBe(200);
    const desktop = (await desktopRes.json()) as {
      desktopPort: number;
      noVncUrl: string;
      baseUrl: string;
      display: string;
      size: string;
    };
    expect(desktop.desktopPort).toBe(16080);
    expect(desktop.noVncUrl).toContain("http://127.0.0.1:16080");
    expect(desktop.baseUrl).toBe("http://127.0.0.1:16080");
    expect(desktop.display).toBe(":99");
    expect(desktop.size).toBe("1280x800");

    // A2A agent card
    const cardRes = await fetch(`${agent.url}/.well-known/agent-card.json`);
    expect(cardRes.status).toBe(200);
    const card = (await cardRes.json()) as {
      name: string;
      defaultOutputModes?: string[];
      supportedInterfaces?: Array<{ url: string }>;
    };
    expect(card.name).toBe("browser-agent");
    expect(card.defaultOutputModes).toContain("text/html");
    expect(card.supportedInterfaces?.[0]?.url).toBe(`${agent.url}/a2a`);
  });

  it("handles /api/chat, /api/state, /api/chat/new, and /a2a offline using demo-model", async () => {
    const agent = await startAgent({
      port: 0,
      desktopPort: 16081,
      cdpUrl: "http://127.0.0.1:19223",
      siteUrl: "http://127.0.0.1:17711/",
    });
    closers.push(() => agent.close());

    // Submit a prompt that trips the URL allowlist inside browser_open (never touches CDP)
    const chatRes = await fetch(`${agent.url}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Open https://example.com" }),
    });
    expect(chatRes.status).toBe(202);

    let state: { busy: boolean; error?: string; messages?: Array<{ role: string; text?: string }> } = { busy: true };
    await waitFor(async () => {
      const r = await fetch(`${agent.url}/api/state`);
      state = (await r.json()) as typeof state;
      return !state.busy;
    });
    expect(state.error).toBeUndefined();

    const transcript = await agent.transcript();
    const toolMsg = transcript.find((m) => m.role === "tool" && m.toolName === "browser_open");
    expect(toolMsg?.isError).toBe(true);
    expect(toolMsg?.text).toContain("127.0.0.1");
    const reply = transcript.filter((m) => m.role === "assistant").at(-1)?.text ?? "";
    expect(reply).toContain("I couldn't do that");

    // New thread via /api/chat/new
    const newRes = await fetch(`${agent.url}/api/chat/new`, { method: "POST" });
    expect(newRes.status).toBe(200);
    const newBody = (await newRes.json()) as { conversationId: number };
    expect(typeof newBody.conversationId).toBe("number");

    // A2A JSON-RPC SendMessage
    const a2aRes = await fetch(`${agent.url}/a2a`, {
      method: "POST",
      headers: { "content-type": "application/json", "a2a-version": "1.0" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "req-1",
        method: "SendMessage",
        params: {
          message: {
            messageId: "m-1",
            role: "ROLE_USER",
            parts: [{ text: "Open https://example.com" }],
          },
        },
      }),
    });
    expect(a2aRes.status).toBe(200);
    const a2aJson = (await a2aRes.json()) as { result?: unknown; error?: unknown };
    expect(a2aJson.error).toBeUndefined();
    expect(a2aJson.result).toBeDefined();
  });

  it("enforces checkUrl loopback and blocked port rules", () => {
    expect(() => checkUrl("https://example.com", [9222, 6080])).toThrow(/127\.0\.0\.1/);
    expect(() => checkUrl("http://127.0.0.1:9222/json", [9222, 6080])).toThrow(/off limits/);
    expect(() => checkUrl("http://127.0.0.1:6080/vnc.html", [9222, 6080])).toThrow(/off limits/);
    expect(() => checkUrl("file:///etc/passwd", [9222, 6080])).toThrow(/Only http\(s\)/);
    expect(checkUrl("http://127.0.0.1:7710/", [9222, 6080]).hostname).toBe("127.0.0.1");
  });
});
