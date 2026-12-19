// Put a local video into the open upload dialog's <input type=file accept=video…> via CDP.
// With a .jpg/.png file it sets the Reel cover instead: the image-only input of the open "Choose a thumbnail" dialog.
//
// Needed because chrome-devtools-mcp's upload_file resolves paths in WSL, but Chrome
// runs on Windows and needs a Windows path. This sends DOM.setFileInputFiles directly.
//
// Usage (from the project root):
//   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4" [tab-url-substring]
// Add --click "Create reel" to have the script click that button itself. It intercepts the file picker the button opens,
// so no Windows "Open" window appears (one opened by a normal click stays on the user's screen after the upload).
// Since 2026-12-19 that click may load a new page (facebook.com/reels/create) instead of opening a modal. The script
// then waits for the new page and retries finding the input for up to 20 s ("Cannot find context" is retried).
// The path may be relative, /mnt/c/... or C:\....
// tab-url-substring defaults to "facebook.com".
// Tab choice: the user may have their own tab on the same URL (e.g. the page's Reels list), so the poster marks its own
// tab first with evaluate_script `() => { window.name = "shopee-poster"; }` (kept across same-site navigations).
// Among the tabs whose URL matches, the script uses the one marked with --tab-name (default "shopee-poster").
// With no marked tab it uses the only matching tab; with several unmarked matches it stops and lists them, never guessing.

import path from "node:path";

const CDP = process.env.CDP_URL || "http://127.0.0.1:9333";
const args = process.argv.slice(2);
const clickAt = args.indexOf("--click");
const clickLabel = clickAt >= 0 ? args.splice(clickAt, 2)[1] : "";
if (clickAt >= 0 && !clickLabel) { console.error("--click needs a button label"); process.exit(2); }
const nameAt = args.indexOf("--tab-name");
const tabName = nameAt >= 0 ? args.splice(nameAt, 2)[1] : "shopee-poster";
if (nameAt >= 0 && !tabName) { console.error("--tab-name needs a value"); process.exit(2); }
const [input, match = "facebook.com"] = args;
if (!input) { console.error("usage: set_video_file.mjs <mp4 or jpg/png path> [tab-url-substring] [--click <button label>] [--tab-name <window.name>]"); process.exit(2); }

// Relative paths (e.g. "data/<product>/output/promo.mp4" from the project root) are resolved against the current directory.
const isWin = /^[A-Za-z]:[\\/]/.test(input);
const isImage = /\.(jpe?g|png)$/i.test(input);
const abs = isWin ? input : path.resolve(input);
const winPath = abs.startsWith("/mnt/")
  ? abs.replace(/^\/mnt\/([a-z])\//, (_, d) => `${d.toUpperCase()}:\\`).replace(/\//g, "\\")
  : abs;

const tabs = (await (await fetch(`${CDP}/json/list`)).json()).filter((t) => t.type === "page" && t.url.includes(match));
if (!tabs.length) { console.error(`ERR no tab whose URL contains "${match}"`); process.exit(1); }
// Read each candidate's window.name over a short-lived connection.
const windowName = (t) => new Promise((res) => {
  const w = new WebSocket(t.webSocketDebuggerUrl);
  const done = (v) => { clearTimeout(timer); try { w.close(); } catch {} res(v); };
  const timer = setTimeout(() => done(null), 3000);
  w.onopen = () => w.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: "window.name", returnByValue: true } }));
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) done(m.result?.result?.value ?? null); };
  w.onerror = () => done(null);
});
const names = await Promise.all(tabs.map(windowName));
const marked = tabs.filter((_, i) => names[i] === tabName);
const list = () => tabs.map((t, i) => `  ${t.url.slice(0, 90)}  window.name=${JSON.stringify(names[i])}`).join("\n");
let tab;
if (marked.length === 1) tab = marked[0];
else if (marked.length > 1) { console.error(`ERR ${marked.length} tabs are marked "${tabName}"; close the extra ones:\n${list()}`); process.exit(1); }
else if (tabs.length === 1) { tab = tabs[0]; console.log(`note: no tab marked "${tabName}"; using the only tab that matches "${match}"`); }
else {
  console.error(`ERR ${tabs.length} tabs match "${match}" and none is marked "${tabName}". In your own tab run ` +
    `evaluate_script \`() => { window.name = "${tabName}"; }\`, then run this again:\n${list()}`);
  process.exit(1);
}

const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});
let onChooser;
const chooser = new Promise((res) => { onChooser = res; });
// Main-frame navigation after the click (Facebook's "Create reel" may load /reels/create): the input on the old page
// is about to vanish, so wait for the new page's load event before looking for the input.
let navStarted = false, onLoaded;
const loaded = new Promise((res) => { onLoaded = res; });
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Page.fileChooserOpened") onChooser(m.params);
  if (m.method === "Page.frameStartedLoading" || (m.method === "Page.frameNavigated" && !m.params.frame.parentId)) navStarted = true;
  if (m.method === "Page.loadEventFired") onLoaded();
  const p = m.id && pending.get(m.id);
  if (p) { pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
ws.onopen = async () => {
  try {
    if (clickLabel) {
      // Interception lasts until this connection closes, so the page's own file pickers work normally afterwards.
      await send("Page.enable");
      await send("Page.setInterceptFileChooserDialog", { enabled: true });
      const clicked = await send("Runtime.evaluate", {
        userGesture: true, // without it Chrome ignores the page's request for a file picker
        returnByValue: true,
        expression: `(() => {
          const want = ${JSON.stringify(clickLabel)};
          const hits = [...document.querySelectorAll('[role=button], button')]
            .filter((b) => b.getClientRects().length && (b.getAttribute('aria-label') || b.innerText || '').trim() === want);
          if (hits.length === 1) hits[0].click();
          return hits.length;
        })()`,
      });
      if (clicked.result.value !== 1) throw new Error(`expected 1 "${clickLabel}" button, found ${clicked.result.value}; nothing clicked`);
      // No picker within 5 s is fine: the older flow opens a modal instead, and its input is found below.
      const opened = await Promise.race([chooser, new Promise((res) => setTimeout(res, 5000))]);
      console.log(opened ? "file picker intercepted" : "no file picker requested");
      // Give a navigation triggered by the click a moment to start, then wait for the new page to load (max 15 s).
      if (opened) await new Promise((r) => setTimeout(r, 2000));
      if (navStarted) {
        console.log("page is navigating; waiting for it to load");
        await Promise.race([loaded, new Promise((r) => setTimeout(r, 15000))]);
      }
    }
    const findInput = () => send("Runtime.evaluate", {
      expression: isImage ? `(() => {
        // Only the thumbnail dialog's own input (accept ".png,.jpg,.jpeg"). The page's "Add cover photo" input
        // (accept "image/*,...") changes the page's banner, so there is no fallback to other image inputs.
        const title = [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === 'Choose a thumbnail');
        const isCover = (i) => /^\\.(png|jpe?g)/.test((i.accept || '').trim());
        for (let el = title; el && el !== document.body; el = el.parentElement) {
          const hit = [...el.querySelectorAll('input[type=file]')].find(isCover);
          if (hit) return hit;
        }
      })()` : `(() => {
        // Prefer an input that takes only video (accept starts with "video"): the page's photo composer also has an
        // input whose accept includes video/*, and setting that one opens the wrong flow. Then fall back to any video input.
        const inputs = (root) => [...root.querySelectorAll('input[type=file]')];
        const videoOnly = (root) => inputs(root).find((i) => (i.accept || '').trim().startsWith('video'));
        const anyVideo = (root) => inputs(root).find((i) => (i.accept || '').includes('video'));
        const dialog = document.querySelector('[role=dialog]');
        return (dialog && videoOnly(dialog)) || videoOnly(document) || (dialog && anyVideo(dialog)) || anyVideo(document);
      })()`,
    });
    // After a click the page may navigate: its old execution context is gone ("Cannot find context with specified id")
    // and the new page needs a moment to render the input. Retry both for up to 20 s.
    let result;
    for (let tries = 0, deadline = Date.now() + (clickLabel ? 20000 : 0); ; tries++) {
      try {
        ({ result } = await findInput());
        if (result.objectId || Date.now() > deadline) break;
      } catch (e) {
        if (!/context|Execution context was destroyed|Inspected target navigated/i.test(e.message) || Date.now() > deadline) throw e;
      }
      await new Promise((r) => setTimeout(r, 750));
      if (tries === 0 && clickLabel) console.log("waiting for the upload input (the page may have navigated)");
    }
    if (!result?.objectId) throw new Error(isImage ? "no thumbnail input found; is the \"Choose a thumbnail\" dialog open?" : "no video file input found; is the upload dialog open?");
    const acc = await send("Runtime.callFunctionOn", { objectId: result.objectId, functionDeclaration: "function() { return this.accept }", returnByValue: true });
    await send("DOM.setFileInputFiles", { files: [winPath], objectId: result.objectId });
    // Facebook may replace the input as soon as it reads the file, so an empty list here doesn't mean the upload failed:
    // the page itself shows whether it started (e.g. "Uploading", then "Your reel is safe to publish!").
    const chk = await send("Runtime.callFunctionOn", {
      objectId: result.objectId,
      functionDeclaration: "function() { return [...(this.files || [])].map((f) => f.name + ' (' + f.size + ' bytes)') }",
      returnByValue: true,
    });
    console.log(`ok tab="${tab.url.slice(0, 80)}" marked=${marked.length === 1} file="${winPath}" input_accept="${String(acc.result.value).slice(0, 40)}" files=${JSON.stringify(chk.result.value)}`);
  } catch (err) {
    console.error("ERR", err.message);
    process.exitCode = 1;
  }
  ws.close();
};
