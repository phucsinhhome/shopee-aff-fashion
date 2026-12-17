// Close Windows file pickers ("Open" dialogs) left open by the automation Chrome (port 9333).
// They are native windows, so the chrome MCP can't see them. Only dialogs owned by that Chrome are closed,
// never the user's other Chrome, Edge or app windows.
//
// Usage: ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/close_file_pickers.mjs
// Prints "ok closed=<n> left=<n>". Exit code 1 if any is still open or the check failed.

import { execFileSync } from "node:child_process";

const port = new URL(process.env.CDP_URL || "http://127.0.0.1:9333").port;
const ps = `
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class Pickers {
  delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public static List<IntPtr> Find(uint chrome) {
    var r = new List<IntPtr>();
    EnumWindows((h, l) => {
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      uint p; GetWindowThreadProcessId(GetWindow(h, 4), out p);
      if (IsWindowVisible(h) && c.ToString() == "#32770" && p == chrome) r.Add(h);
      return true;
    }, IntPtr.Zero);
    return r;
  }
  public static void Close(IntPtr h) { PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); }
}
"@
$c = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match 'remote-debugging-port=${port}\\b' -and $_.CommandLine -notmatch '--type=' })
if ($c.Count -ne 1) { throw "expected 1 automation Chrome on port ${port}, found $($c.Count)" }
$id = [uint32]$c[0].ProcessId
$found = [Pickers]::Find($id)
foreach ($h in $found) { [Pickers]::Close($h) }
if ($found.Count) { Start-Sleep -Milliseconds 1000 }
$left = [Pickers]::Find($id).Count
Write-Output "closed=$($found.Count - $left) left=$left"
`;

try {
  const out = execFileSync("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")],
    { encoding: "utf8", timeout: 60000 }).trim();
  console.log(`ok ${out}`);
  if (!/left=0$/.test(out)) process.exitCode = 1;
} catch (err) {
  console.error("ERR", (err.stderr || err.message).toString().slice(0, 600));
  process.exitCode = 1;
}
