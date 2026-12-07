// Put a local video into the open upload dialog's <input type=file accept=video…> via CDP.
//
// Needed because chrome-devtools-mcp's upload_file resolves paths in WSL, but Chrome
// runs on Windows and needs a Windows path. This sends DOM.setFileInputFiles directly.
//
// Usage (from the project root):
//   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4" [tab-url-substring]
// The path may be relative, /mnt/c/... or C:\....
// tab-url-substring defaults to "facebook.com". The newest matching tab is used.

import path from "node:path";

const CDP = process.env.CDP_URL || "http://127.0.0.1:9333";
const [input, match = "facebook.com"] = process.argv.slice(2);
if (!input) { console.error("usage: set_video_file.mjs <mp4 path> [tab-url-substring]"); process.exit(2); }

// Relative paths (e.g. "data/<product>/output/promo.mp4" from the project root) are resolved against the current directory.
const isWin = /^[A-Za-z]:[\\/]/.test(input);
const abs = isWin ? input : path.resolve(input);
const winPath = abs.startsWith("/mnt/")
  ? abs.replace(/^\/mnt\/([a-z])\//, (_, d) => `${d.toUpperCase()}:\\`).replace(/\//g, "\\")
  : abs;

const tabs = (await (await fetch(`${CDP}/json/list`)).json()).filter((t) => t.type === "page" && t.url.includes(match));
if (!tabs.length) { console.error(`ERR no tab whose URL contains "${match}"`); process.exit(1); }
const tab = tabs[0]; // /json/list lists the most recently active tab first

const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  const p = m.id && pending.get(m.id);
  if (p) { pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
ws.onopen = async () => {
  try {
    const { result } = await send("Runtime.evaluate", {
      expression: `(() => {
        const pick = (root) => [...root.querySelectorAll('input[type=file]')].find((i) => (i.accept || '').includes('video'));
        const dialog = document.querySelector('[role=dialog]');
        return (dialog && pick(dialog)) || pick(document);
      })()`,
    });
    if (!result.objectId) throw new Error("no video file input found; is the upload dialog open?");
    await send("DOM.setFileInputFiles", { files: [winPath], objectId: result.objectId });
    const chk = await send("Runtime.evaluate", {
      expression: `[...document.querySelectorAll('input[type=file]')].flatMap((i) => [...i.files].map((f) => f.name + ' (' + f.size + ' bytes)'))`,
      returnByValue: true,
    });
    console.log(`ok tab="${tab.url.slice(0, 80)}" file="${winPath}" inputs=${JSON.stringify(chk.result.value)}`);
  } catch (err) {
    console.error("ERR", err.message);
    process.exitCode = 1;
  }
  ws.close();
};
