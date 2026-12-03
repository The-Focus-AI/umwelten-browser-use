/**
 * A deterministic stand-in model so the browser habitat runs without API keys.
 *
 * It reads only what a real model would see, which is the user's request and
 * the tool results (accessibility snapshots), and finds element refs by role and
 * accessible name, the same way a model would. It understands:
 *   - a URL (default: the demo site) to open,
 *   - `add a task "X"`,
 *   - `mark "X" done`,
 *   - `screenshot`.
 * Set BROWSER_AGENT_MODEL=mycel:<id> for a real model.
 */
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
  type AssistantMessage,
  type Message,
  type MutableModels,
} from "@earendil-works/pi-ai";

function textOf(content: unknown): string {
  let text = "";
  if (typeof content === "string") text = content;
  else if (Array.isArray(content)) {
    text = content
      .map((b: unknown) => (b && typeof b === "object" && "text" in b ? String((b as { text: unknown }).text) : ""))
      .join("\n");
  }
  // A string tool result may arrive JSON-encoded.
  if (text.startsWith('"')) {
    try {
      return String(JSON.parse(text));
    } catch {
      return text;
    }
  }
  return text;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function refOf(snapshot: string, role: string, name: string): string | undefined {
  return snapshot.match(new RegExp(`${role} "${escapeRe(name)}"[^\\n]*\\[ref=(\\w+)\\]`))?.[1];
}

let seq = 0;
const call = (name: string, args: Record<string, unknown>): AssistantMessage =>
  fauxAssistantMessage([fauxToolCall(name, args as never, { id: `demo-${++seq}` })], { stopReason: "toolUse" });

export function demoTurn(messages: Message[], defaultUrl: string): AssistantMessage {
  const lastUser = messages.map((m) => m.role).lastIndexOf("user");
  const ask = textOf(messages[lastUser]?.content);
  const results = messages
    .slice(lastUser + 1)
    .filter((m): m is Extract<Message, { role: "toolResult" }> => m.role === "toolResult");
  const used = (name: string): boolean => results.some((r) => r.toolName === name);
  const last = results.at(-1);
  if (last?.isError) return fauxAssistantMessage(`I couldn't do that: ${textOf(last.content)}`);

  // Scripted computer use: `computer: click X,Y then type "..." and press Return`,
  // one action per step, in the order written.
  if (/^computer:/i.test(ask)) {
    const steps = [...ask.matchAll(/click (\d+),\s*(\d+)|type ["“]([^"”]+)["”]|press ([\w+]+)/gi)].map((m) =>
      m[1] ? call("computer_click", { x: Number(m[1]), y: Number(m[2]) }) : m[3] ? call("computer_type", { text: m[3] }) : call("computer_key", { keys: m[4] }),
    );
    return steps[results.length] ?? fauxAssistantMessage(`Done: ${results.map((r) => textOf(r.content).split(" Screen is")[0]).join(" ")}`);
  }

  // Computer use: this model can't read pixels, so it only shows that it got the screen.
  if (/look at the screen|what'?s on (the )?screen/i.test(ask)) {
    const shot = results.find((r) => r.toolName === "computer_screenshot");
    if (!shot) return call("computer_screenshot", {});
    const images = Array.isArray(shot.content) ? shot.content.filter((b) => b.type === "image").length : 0;
    return fauxAssistantMessage(
      `I took ${images} screenshot of the screen (${textOf(shot.content).match(/\d+x\d+/)?.[0] ?? "?"} px). I'm the offline demo model, so I can't read it; a vision model such as mycel:z-ai/glm-5.3-flash can.`,
    );
  }

  const url = ask.match(/https?:\/\/\S+?(?=[\s,)]|$)|\b(?:localhost|127\.0\.0\.1):\d+\S*/)?.[0] ?? defaultUrl;
  const add = ask.match(/add (?:a )?task[: ]*["“]([^"”]+)["”]/i)?.[1];
  const done = ask.match(/mark ["“]([^"”]+)["”] (?:as )?done/i)?.[1];
  const wantsShot = /screenshot|show me/i.test(ask);

  if (!used("browser_open")) return call("browser_open", { url });
  const snapshot = [...results].reverse().map((r) => textOf(r.content)).find((t) => t.startsWith("Page:")) ?? "";

  if (add && !used("browser_type")) {
    const ref = refOf(snapshot, "textbox", "New task");
    if (!ref) return fauxAssistantMessage("I don't see a New task field on this page.");
    return call("browser_type", { ref, text: add, submit: true });
  }
  if (done && !used("browser_click")) {
    const ref = refOf(snapshot, "checkbox", `Done: ${done}`);
    if (!ref) return fauxAssistantMessage(`I don't see a task called "${done}" on this page.`);
    return call("browser_click", { ref });
  }
  if (wantsShot && !used("browser_screenshot")) return call("browser_screenshot", {});

  const status = snapshot.match(/status[^\n]*?: (.+)$/m)?.[1]?.trim();
  const title = snapshot.match(/^Title: (.+)$/m)?.[1];
  return fauxAssistantMessage(
    [
      `I opened ${title ? `“${title}”` : url}${add ? `, added “${add}”` : ""}${done ? `, marked “${done}” done` : ""}.`,
      status ? `The page now says: ${status}.` : "",
      "(Offline demo model. Set BROWSER_AGENT_MODEL=mycel:<id> for a real one.)",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export function installDemoModel(models: MutableModels, defaultUrl: string) {
  const faux = fauxProvider({ provider: "demo", models: [{ id: "browser-demo" }] });
  models.setProvider(faux.provider);
  const topUp = (): void => {
    const missing = 50 - faux.getPendingResponseCount();
    if (missing > 0) faux.appendResponses(Array.from({ length: missing }, () => step));
  };
  const step = (context: { messages: Message[] }): AssistantMessage => {
    topUp();
    return demoTurn(context.messages, defaultUrl);
  };
  topUp();
  return { ref: { provider: "demo", modelId: "browser-demo" }, topUp };
}
