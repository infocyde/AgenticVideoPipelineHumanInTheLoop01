// Before every flyover (new-episode section 2b): are flyovers switched on in config.yaml, and can the tools actually be
// reached? Blender: the executable runs (--version) and the blender-previz skill's runner is installed. Grok Imagine
// runs in the user's browser, so this script can only check its switch and the kit's `npm run grok`; the signed-in
// check (grok.com/imagine shows the prompt box, not a sign-in page) is done in the browser by the grok-imagine skill.
//
// Usage: npm run flyover-check [-- --json]
// Exit code 0 when at least one flyover tool is on and reachable, 1 otherwise (flyovers are then skipped).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./lib/config.ts";
import { ROOT } from "./lib/util.ts";

type Tool = { enabled: boolean; ready: boolean; detail: string };

const cfg = loadConfig().flyovers;
const json = process.argv.includes("--json");

const blenderCandidates = (): string[] => {
  const list = [process.env.BLENDER, cfg.blender.path].filter((p): p is string => !!p);
  const pf = process.env.ProgramFiles ?? "C:/Program Files";
  for (const v of ["5.2", "5.1", "5.0", "4.5", "4.4", "4.3", "4.2"]) list.push(join(pf, "Blender Foundation", `Blender ${v}`, "blender.exe"));
  list.push("blender");
  return list;
};

const checkBlender = (): Tool => {
  if (!cfg.blender.enabled) return { enabled: false, ready: false, detail: "off in config.yaml (flyovers.blender.enabled)" };
  const runner = join(homedir(), ".claude", "skills", "blender-previz", "scripts", "previz_run.py");
  if (!existsSync(runner)) return { enabled: true, ready: false, detail: `blender-previz skill not installed (${runner})` };
  for (const exe of blenderCandidates()) {
    if (exe !== "blender" && !existsSync(exe)) continue;
    try {
      const out = execFileSync(exe, ["--version"], { encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "ignore"] });
      const version = out.split(/\r?\n/)[0]?.trim() ?? "";
      const m = /Blender (\d+)\.(\d+)/.exec(version);
      if (m && (Number(m[1]) < 4 || (Number(m[1]) === 4 && Number(m[2]) < 2)))
        return { enabled: true, ready: false, detail: `${version} at ${exe}: blender-previz needs 4.2+` };
      return { enabled: true, ready: true, detail: `${version} at ${exe}` };
    } catch {
      /* try the next one */
    }
  }
  return { enabled: true, ready: false, detail: "no working Blender found (set flyovers.blender.path or BLENDER)" };
};

const checkGrok = (): Tool => {
  if (!cfg.grok_imagine.enabled) return { enabled: false, ready: false, detail: "off in config.yaml (flyovers.grok_imagine.enabled)" };
  if (!existsSync(join(ROOT, "scripts", "grok.ts"))) return { enabled: true, ready: false, detail: "npm run grok (scripts/grok.ts) missing" };
  return { enabled: true, ready: true, detail: "switch on; confirm the browser is signed in at grok.com/imagine before generating (grok-imagine skill)" };
};

const result = { blender: checkBlender(), grok_imagine: checkGrok(), max_per_video: cfg.max_per_video };
const usable = (result.blender.ready || result.grok_imagine.ready) && cfg.max_per_video > 0;

if (json) console.log(JSON.stringify({ ...result, usable }, null, 2));
else {
  const line = (name: string, t: Tool) => console.log(`${t.ready ? "✔" : t.enabled ? "✖" : "–"} ${name}: ${t.detail}`);
  line("Blender flyby", result.blender);
  line("Grok Imagine clip", result.grok_imagine);
  console.log(usable ? `Flyovers available (up to ${cfg.max_per_video} per video).` : "No flyover tool available: skip flyovers for this video.");
}
process.exit(usable ? 0 : 1);
