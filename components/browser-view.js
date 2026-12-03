/**
 * Umwelten Shell component: `browser-view`
 *
 * Mounts in the Workbench Right Pane (`zone: "right"`, `title: "Live Browser"`)
 * or directly into `shell:region` in solo mode. Fetches `/api/desktop` to embed
 * the live noVNC desktop iframe alongside a Reload button, an Open in new tab
 * link, and a Latest Screenshot tab reading `ui://` captures from `/api/state`.
 */

import { serviceKey } from "../substrate/index.js";

const regionKey = serviceKey("shell:region");
const baseKey = serviceKey("shell:base");
const workbenchKey = serviceKey("shell:workbench");

const STYLE_CSS = `
.umw-browser-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 440px;
  height: 100%;
}
.umw-bv-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.umw-bv-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.umw-bv-title h2 { margin: 0; }
.umw-bv-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.umw-bv-tabs {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  overflow: hidden;
}
.umw-bv-tabs button {
  border: 0;
  background: var(--surface);
  color: var(--ink-3);
  padding: 4px 10px;
  font-size: 12.5px;
  cursor: pointer;
  font-family: var(--font-sans);
}
.umw-bv-tabs button + button { border-left: 1px solid var(--border); }
.umw-bv-tabs button[aria-selected="true"] {
  background: var(--bg-subtle);
  color: var(--ink);
  font-weight: 600;
}
.umw-bv-stage {
  flex: 1;
  min-height: 360px;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  overflow: hidden;
  background: var(--bg-subtle);
}
.umw-bv-frame {
  flex: 1;
  width: 100%;
  min-height: 360px;
  border: 0;
  background: #111827;
  display: block;
}
.umw-bv-shot-frame {
  flex: 1;
  width: 100%;
  min-height: 360px;
  border: 0;
  background: #fff;
  display: block;
}
.umw-bv-empty {
  padding: 20px;
  color: var(--ink-3);
  font-size: 13px;
}
.umw-bv-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.umw-bv-url {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
`;

export default {
  name: "browser-view",
  inject: [regionKey, baseKey],
  apply(ctx, view) {
    const region = view.get(regionKey);
    const base = view.get(baseKey);
    const apiUrl = (path) => new URL(path.replace(/^\//, ""), new URL("../", base)).href;

    const style = document.createElement("style");
    style.textContent = STYLE_CSS;
    document.head.append(style);

    const card = document.createElement("section");
    card.className = "shell-card umw-browser-view";
    card.dataset.component = "browser-view";
    card.dataset.zone = "right";
    card.dataset.title = "Live Browser";

    const head = document.createElement("div");
    head.className = "umw-bv-head";

    const titleWrap = document.createElement("div");
    titleWrap.className = "umw-bv-title";
    const dot = document.createElement("span");
    dot.className = "live-dot off";
    const heading = document.createElement("h2");
    heading.textContent = "Live Browser";
    const infoTag = document.createElement("span");
    infoTag.className = "tag";
    infoTag.hidden = true;
    titleWrap.append(dot, heading, infoTag);

    const modeTabs = document.createElement("div");
    modeTabs.className = "umw-bv-tabs";
    modeTabs.setAttribute("role", "tablist");
    const tabLive = document.createElement("button");
    tabLive.type = "button";
    tabLive.setAttribute("role", "tab");
    tabLive.textContent = "Live View";
    const tabShot = document.createElement("button");
    tabShot.type = "button";
    tabShot.setAttribute("role", "tab");
    tabShot.textContent = "Screenshot";
    modeTabs.append(tabLive, tabShot);

    const actions = document.createElement("div");
    actions.className = "umw-bv-actions";
    const reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.className = "btn secondary sm";
    reloadBtn.textContent = "Reload";
    const openLink = document.createElement("a");
    openLink.className = "btn ghost sm";
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.textContent = "Open in new tab";
    openLink.hidden = true;
    actions.append(modeTabs, reloadBtn, openLink);

    head.append(titleWrap, actions);

    const stage = document.createElement("div");
    stage.className = "umw-bv-stage";

    const liveFrame = document.createElement("iframe");
    liveFrame.className = "umw-bv-frame";
    liveFrame.title = "Live Browser (noVNC)";

    const shotFrame = document.createElement("iframe");
    shotFrame.className = "umw-bv-shot-frame";
    shotFrame.title = "Latest Browser Screenshot";
    shotFrame.setAttribute("sandbox", "allow-scripts");
    shotFrame.hidden = true;

    const emptyNote = document.createElement("div");
    emptyNote.className = "umw-bv-empty";
    emptyNote.hidden = true;

    stage.append(liveFrame, shotFrame, emptyNote);

    const foot = document.createElement("div");
    foot.className = "umw-bv-foot";
    const urlLine = document.createElement("span");
    urlLine.className = "mono umw-bv-url";
    urlLine.textContent = "Loading desktop endpoint…";
    const errLine = document.createElement("span");
    errLine.style.color = "var(--danger)";
    errLine.hidden = true;
    foot.append(urlLine, errLine);

    card.append(head, stage, foot);
    region.append(card);

    let disposed = false;
    let pollTimer;
    let abort = null;
    let activeMode = "live";
    let noVncUrl = "";
    let lastShotUri = "";

    function setError(msg) {
      if (!msg) {
        errLine.hidden = true;
        errLine.textContent = "";
      } else {
        errLine.hidden = false;
        errLine.textContent = String(msg);
      }
    }

    function renderMode() {
      tabLive.setAttribute("aria-selected", String(activeMode === "live"));
      tabShot.setAttribute("aria-selected", String(activeMode === "screenshot"));
      if (activeMode === "live") {
        shotFrame.hidden = true;
        if (noVncUrl) {
          liveFrame.hidden = false;
          emptyNote.hidden = true;
        } else {
          liveFrame.hidden = true;
          emptyNote.hidden = false;
          emptyNote.textContent = "Desktop noVNC URL is not available yet.";
        }
      } else {
        liveFrame.hidden = true;
        if (lastShotUri) {
          shotFrame.hidden = false;
          emptyNote.hidden = true;
        } else {
          shotFrame.hidden = true;
          emptyNote.hidden = false;
          emptyNote.textContent = "No browser screenshot captured in this thread yet. Ask the agent for a screenshot.";
        }
      }
    }

    async function loadDesktop(forceReload = false) {
      if (disposed) return;
      try {
        const res = await fetch(apiUrl("/api/desktop"), { signal: abort?.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const nextUrl = data.noVncUrl || (data.desktopPort ? `http://127.0.0.1:${data.desktopPort}` : "");
        if (nextUrl) {
          const changed = nextUrl !== noVncUrl;
          noVncUrl = nextUrl;
          if (changed || forceReload || !liveFrame.src) {
            liveFrame.src = nextUrl;
          }
          openLink.href = nextUrl;
          openLink.hidden = false;
          dot.className = "live-dot";
          urlLine.textContent = nextUrl;
        }
        if (data.size || data.desktopPort) {
          infoTag.textContent = [data.size, data.desktopPort ? `:${data.desktopPort}` : ""].filter(Boolean).join(" · ");
          infoTag.hidden = false;
        }
        setError("");
      } catch (err) {
        if (err?.name === "AbortError" || disposed) return;
        dot.className = "live-dot danger";
        setError(err?.message ?? String(err));
      }
      renderMode();
    }

    async function refreshScreenshot() {
      if (disposed) return;
      try {
        const res = await fetch(apiUrl("/api/state"), { signal: abort?.signal });
        if (!res.ok) return;
        const st = await res.json();
        const messages = Array.isArray(st.messages) ? st.messages : [];
        let latest = null;
        for (let i = messages.length - 1; i >= 0; i--) {
          const ui = messages[i]?.ui;
          if (!Array.isArray(ui) || !ui.length) continue;
          for (let j = ui.length - 1; j >= 0; j--) {
            const item = ui[j];
            if (item && typeof item.text === "string" && /^ui:\/\/(browser|computer)\//.test(String(item.uri || ""))) {
              latest = item;
              break;
            }
          }
          if (latest) break;
        }
        if (latest && latest.uri !== lastShotUri) {
          lastShotUri = String(latest.uri);
          shotFrame.srcdoc = latest.text;
        }
      } catch {
        // Ignore transient state fetch errors
      }
      renderMode();
    }

    tabLive.onclick = () => {
      activeMode = "live";
      renderMode();
    };

    tabShot.onclick = () => {
      activeMode = "screenshot";
      void refreshScreenshot();
    };

    reloadBtn.onclick = () => {
      if (activeMode === "live") {
        void loadDesktop(true);
      } else {
        lastShotUri = "";
        void refreshScreenshot();
      }
    };

    ctx.declare({
      inject: [workbenchKey],
      activate(wbView) {
        const wb = wbView.get(workbenchKey);
        wb.registerPanel({
          id: "browser-view",
          title: "Live Browser",
          zone: "right",
          order: 5,
          element: card,
          onActivate: () => {
            if (activeMode === "screenshot") void refreshScreenshot();
          },
        });
        let hasStoredRight = false;
        try {
          const stored = JSON.parse(globalThis.localStorage?.getItem("umw.workbench.v1") || "{}");
          hasStoredRight = typeof stored?.activeRightId === "string" && stored.activeRightId.length > 0;
        } catch {
          hasStoredRight = false;
        }
        if (!hasStoredRight) {
          wb.openRightTab("browser-view");
        }
      },
    });

    abort = new AbortController();
    void loadDesktop(true);
    void refreshScreenshot();

    function schedule() {
      if (disposed) return;
      pollTimer = setTimeout(async () => {
        if (activeMode === "screenshot") {
          await refreshScreenshot();
        }
        schedule();
      }, 2000);
    }
    schedule();

    return () => {
      disposed = true;
      clearTimeout(pollTimer);
      abort?.abort();
      card.remove();
      style.remove();
    };
  },
};
