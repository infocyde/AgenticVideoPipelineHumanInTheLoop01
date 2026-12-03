// Back up finished episodes to zips on the external drive, then trim them on disk to what restoring needs.
// An episode and its Shorts are one group, archived when nothing in it has changed for config.yaml archive.older_than_days.
// Each group's episodes/, public/episodes/ and out/ files go into <archive.dir>/<parent slug>.zip (paths kept, so
// restoring is an unzip at the repo root). Phase 1 zips every group, tests the zip and checks its file list against the
// disk. Phase 2 moves every media file and working file of the verified groups to the Recycle Bin, never a permanent
// delete (the user's rule, 2026-12-02: they confirm by emptying the bin); small text files stay (scripts/lib/archive.ts).
// Phase 2 stops before the bin would pass 95% of its size limit (Windows would silently purge its oldest items): empty
// the bin and run --apply again; groups already zipped reuse their zip.
// Usage:
//   npm run archive                          dry run: what would be archived and how much space it frees
//   npm run archive -- --apply [--limit N] [--only <slug>]   zip + verify all, then recycle (oldest groups first)
//   npm run archive -- --restore <slug> [--zip <file>]       unzip a group back into the repo (overwrites)
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, rmdirSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse as parsePath, relative } from "node:path";
import { compareZip, groupRoot, groupSlugs, keepLocally, MARKER, parse7zList, recycleUnits } from "./lib/archive.ts";
import { loadConfig } from "./lib/config.ts";
import { bold, dim, fail, info, ok, parseArgs, ROOT, warn } from "./lib/util.ts";

type FileRec = { rel: string; abs: string; size: number; mtime: number };
type MarkerEntry = {
  zip: string;
  archivedAt: string;
  members: string[];
  files: number;
  bytes: number;
  freed: number;
  trimmed?: boolean; // false: zipped and verified, files not yet recycled (missing on entries from before 2026-12-02 = trimmed)
  recycledAt?: string;
  restoredAt?: string;
};
const localStamp = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace("T", " ");
};

// Recycle Bin (Windows shell delete with undo). FOF_WANTNUKEWARNING: if Windows can't recycle something it asks
// instead of deleting it permanently, so nothing is ever destroyed without a prompt.
const RECYCLE_PS = `
param([string]$list)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class BriefKitBin {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct OP { public IntPtr hwnd; public uint wFunc; public string pFrom; public string pTo; public ushort fFlags;
    [MarshalAs(UnmanagedType.Bool)] public bool aborted; public IntPtr maps; public string title; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHFileOperation(ref OP op);
  public static int Recycle(string path) {
    // FO_DELETE; FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT | FOF_WANTNUKEWARNING
    var op = new OP { wFunc = 3, pFrom = path + "\\0\\0", fFlags = (ushort)(0x40 | 0x10 | 0x400 | 0x4 | 0x4000) };
    int r = SHFileOperation(ref op);
    return op.aborted ? -1 : r;
  }
}
'@
foreach ($p in [IO.File]::ReadAllLines($list, [Text.Encoding]::UTF8)) {
  if (-not $p) { continue }
  $r = [BriefKitBin]::Recycle($p)
  if ($r -ne 0 -or (Test-Path -LiteralPath $p)) { Write-Output "FAIL $r $p" }
}
`;
const BIN_PS = `
$v = [regex]::Match((mountvol C: /L | Out-String), '\\{[0-9a-fA-F-]+\\}').Value
$cap = (Get-ItemProperty "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$v" -ErrorAction Stop).MaxCapacity
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$used = (Get-ChildItem -LiteralPath "C:\\\`$Recycle.Bin\\$sid" -Force -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
Write-Output "$([int64]$cap * 1MB) $([int64]$used)"
`;
const ps = (script: string, args: string[] = []) => {
  const file = join(tmpdir(), `briefkit-archive-${process.pid}-${Math.random().toString(36).slice(2)}.ps1`);
  writeFileSync(file, "\uFEFF" + script, "utf8");
  try {
    return spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file, ...args], { encoding: "utf8", maxBuffer: 1 << 26 });
  } finally {
    rmSync(file, { force: true });
  }
};
/** The Recycle Bin's size limit on C: and what's in it now, in bytes; null when it can't be read. */
const binState = (): { cap: number; used: number } | null => {
  const r = ps(BIN_PS);
  const m = /^(\d+) (\d*)/.exec((r.stdout ?? "").trim());
  return m && Number(m[1]) > 0 ? { cap: Number(m[1]), used: Number(m[2] || 0) } : null;
};
/** Send these paths (files or folders) to the Recycle Bin. Returns the ones that are still there. */
const recycle = (abs: string[]): string[] => {
  const list = join(tmpdir(), `briefkit-recycle-${process.pid}.txt`);
  writeFileSync(list, abs.join("\r\n"), "utf8");
  try {
    const r = ps(RECYCLE_PS, [list]);
    if (r.status !== 0) return abs.filter((a) => existsSync(a)).concat(r.stderr ? [`(powershell: ${r.stderr.trim().slice(0, 300)})`] : []);
    return (r.stdout ?? "").split(/\r?\n/).filter((l) => l.startsWith("FAIL ")).map((l) => l.slice(5));
  } finally {
    rmSync(list, { force: true });
  }
};

const cfg = loadConfig().archive;
const { flags } = parseArgs();
const DAY = 86_400_000;
const GB = (n: number) => `${(n / 1e9).toFixed(2)} GB`;
const archiveDir = cfg.dir.replace(/\\/g, "/");

const sevenZip = (args: string[], capture = false) => {
  if (!existsSync(cfg.seven_zip)) fail(`7-Zip not found at ${cfg.seven_zip} (config.yaml archive.seven_zip).`);
  const r = spawnSync(cfg.seven_zip, args, { cwd: ROOT, encoding: "utf8", stdio: capture ? "pipe" : ["ignore", "inherit", "inherit"], maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  return { code: r.status ?? 1, out: r.stdout ?? "" };
};

const requireDrive = () => {
  const root = parsePath(archiveDir).root;
  if (!root || !existsSync(root)) fail(`The archive drive ${root || archiveDir} isn't attached (config.yaml archive.dir: ${cfg.dir}).`);
  mkdirSync(archiveDir, { recursive: true });
};
const freeBytes = (dir: string) => {
  const s = statfsSync(dir);
  return s.bavail * s.bsize;
};

const episodeSlugs = () =>
  readdirSync(join(ROOT, "episodes"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(ROOT, "episodes", d.name, "episode.json")))
    .map((d) => d.name);
const parentOf = (slug: string): string | undefined => {
  try {
    const p = (JSON.parse(readFileSync(join(ROOT, "episodes", slug, "episode.json"), "utf8")) as { parent?: unknown }).parent;
    return typeof p === "string" ? p : undefined;
  } catch {
    return undefined;
  }
};
const markerFile = (root: string) => join(ROOT, "episodes", root, MARKER);
const readMarker = (root: string): MarkerEntry[] => (existsSync(markerFile(root)) ? (JSON.parse(readFileSync(markerFile(root), "utf8")) as MarkerEntry[]) : []);

/** The three folders a slug owns. out/<slug> only counts because episodes/<slug> exists (out/ has non-episode folders). */
const areas = (slug: string) => [join(ROOT, "episodes", slug), join(ROOT, "public", "episodes", slug), join(ROOT, "out", slug)];

const walk = (dir: string, acc: FileRec[] = []): FileRec[] => {
  if (!existsSync(dir)) return acc;
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, d.name);
    if (d.isDirectory()) walk(abs, acc);
    else if (d.isFile()) {
      const s = statSync(abs);
      acc.push({ rel: relative(ROOT, abs).replace(/\\/g, "/"), abs, size: s.size, mtime: s.mtimeMs });
    }
  }
  return acc;
};

/** Delete empty folders under dir, bottom-up; the folder itself goes too when `self` and it ends up empty. */
const pruneEmpty = (dir: string, self: boolean): void => {
  if (!existsSync(dir)) return;
  for (const d of readdirSync(dir, { withFileTypes: true })) if (d.isDirectory()) pruneEmpty(join(dir, d.name), true);
  if (self && readdirSync(dir).length === 0) rmdirSync(dir);
};

// ---------- restore ----------
if (flags.restore) {
  const slug = String(flags.restore);
  if (!existsSync(join(ROOT, "episodes", slug))) fail(`No episodes/${slug}/ folder.`);
  const root = groupRoot(slug, parentOf, (s) => existsSync(join(ROOT, "episodes", s, "episode.json")));
  const entries = readMarker(root);
  const zip = (typeof flags.zip === "string" ? flags.zip : entries.at(-1)?.zip) ?? fail(`No archive recorded in episodes/${root}/${MARKER}; pass --zip <file>.`);
  if (!existsSync(zip)) fail(`${zip} not found. Is the archive drive attached?`);
  info(`restoring ${zip} into ${ROOT}`);
  const r = sevenZip(["x", zip, `-o${ROOT}`, "-aoa", "-bso0", "-bsp1"]);
  if (r.code !== 0) fail(`7-Zip exited with code ${r.code}; the restore may be incomplete.`);
  const last = entries.at(-1);
  if (last) {
    last.restoredAt = new Date().toISOString(); // counts as a change, so the group waits older_than_days before re-archiving
    writeFileSync(markerFile(root), JSON.stringify(entries, null, 2));
  }
  ok(`restored group ${root}. Run npm run sync before opening it in Studio.`);
  process.exit(0);
}

// ---------- survey ----------
const now = Date.now();
const groups = groupSlugs(episodeSlugs(), parentOf);
const only = typeof flags.only === "string" ? flags.only : undefined;
type Plan = { root: string; members: string[]; files: FileRec[]; drop: FileRec[]; age: number; total: number; freed: number };
const plans: Plan[] = [];
let tooNew = 0;
let trimmed = 0;

for (const [root, members] of groups) {
  if (only && !members.includes(only)) continue;
  // The marker is the archive's own bookkeeping: never zipped, never counted as a change.
  const files = members.flatMap((s) => areas(s).flatMap((a) => walk(a))).filter((f) => f.rel !== `episodes/${root}/${MARKER}`);
  const restored = readMarker(root).map((e) => (e.restoredAt ? Date.parse(e.restoredAt) : 0));
  const newest = Math.max(0, ...files.map((f) => f.mtime), ...restored);
  const age = (now - newest) / DAY;
  const drop = files.filter((f) => !keepLocally(f.rel, f.size));
  const plan = { root, members, files, drop, age, total: files.reduce((n, f) => n + f.size, 0), freed: drop.reduce((n, f) => n + f.size, 0) };
  if (age < cfg.older_than_days) tooNew++;
  else if (!drop.length) trimmed++;
  else plans.push(plan);
}
plans.sort((a, b) => b.age - a.age);
const limit = flags.limit ? Number(flags.limit) : Infinity;
const todo = plans.slice(0, limit);

console.log(bold(`\nGroups to archive (unchanged for ${cfg.older_than_days}+ days), oldest first:`));
for (const p of todo)
  console.log(`  ${p.root.padEnd(48)} ${String(p.members.length).padStart(2)} ep  ${p.age.toFixed(0).padStart(3)} d  zip ${GB(p.total).padStart(9)}  frees ${GB(p.freed).padStart(9)}`);
const zipTotal = todo.reduce((n, p) => n + p.total, 0);
const freeTotal = todo.reduce((n, p) => n + p.freed, 0);
console.log(dim(`  skipped: ${tooNew} group(s) changed in the last ${cfg.older_than_days} days, ${trimmed} already archived and trimmed`));
console.log(bold(`  ${todo.length} group(s): zips ${GB(zipTotal)} on ${archiveDir}, frees ${GB(freeTotal)} here\n`));

if (!flags.apply) {
  const root = parsePath(archiveDir).root;
  if (!root || !existsSync(root)) warn(`archive drive ${root || archiveDir} isn't attached; --apply will stop until it is`);
  else if (freeBytes(root) < zipTotal) warn(`only ${GB(freeBytes(root))} free on ${root}; --apply will stop when it runs out`);
  info("dry run: nothing written or deleted. Run npm run archive -- --apply to archive these.");
  process.exit(0);
}


// ---------- apply, phase 1: zip and verify every group ----------
requireDrive();
const log = join(archiveDir, "archive-log.md");
if (!existsSync(log)) writeFileSync(log, "# Brief Kit archive log\n\n| Archived | Group | Zip | Files | Zip size | Freed |\n|---|---|---|---|---|---|\n");
const zipped: Plan[] = [];

for (const [i, p] of todo.entries()) {
  console.log(bold(`\n[zip ${i + 1}/${todo.length}] ${p.root} (${p.members.length} episode(s), ${p.files.length} files, ${GB(p.total)})`));
  // A group zipped by an earlier run whose files weren't recycled yet reuses its zip when nothing changed since.
  const last = readMarker(p.root).at(-1);
  if (last && last.trimmed === false && existsSync(last.zip) && last.files === p.files.length && p.files.every((f) => f.mtime <= Date.parse(last.archivedAt))) {
    ok(`already zipped and verified: ${last.zip}`);
    zipped.push(p);
    continue;
  }
  if (freeBytes(archiveDir) < p.total + 1e9) {
    warn(`not enough space on ${archiveDir} for ${p.root} (${GB(p.total)} + 1 GB margin). Zipping stopped here.`);
    break;
  }
  const stamp = localStamp().replace(/[-: ]/g, "");
  const name = existsSync(join(archiveDir, `${p.root}.zip`)) ? `${p.root}-${stamp}.zip` : `${p.root}.zip`;
  const zip = join(archiveDir, name);
  const partial = `${zip}.partial`;
  const list = join(archiveDir, `${name}.list.txt`);
  rmSync(partial, { force: true });
  writeFileSync(list, p.files.map((f) => f.rel).join("\n") + "\n", "utf8");

  // Store only (-mx=0): the media is already compressed; -spd: names are literal, never wildcards.
  if (sevenZip(["a", "-tzip", "-mx=0", "-spd", "-scsUTF-8", "-bso0", "-bsp1", partial, `@${list}`]).code !== 0) fail(`7-Zip failed on ${p.root}; nothing deleted (partial zip: ${partial}).`);
  rmSync(list, { force: true });
  if (sevenZip(["t", partial, "-bso0", "-bsp1"]).code !== 0) fail(`zip test failed for ${p.root}; nothing deleted (${partial}).`);
  const listed = sevenZip(["l", "-slt", "-ba", partial], true);
  const got = parse7zList(listed.out);
  const problems = listed.code === 0 ? compareZip(p.files, got) : [`7z l exited with code ${listed.code}`];
  if (problems.length) fail(`zip doesn't match the disk for ${p.root}; nothing deleted (${partial}):\n  ${problems.slice(0, 10).join("\n  ")}`);
  renameSync(partial, zip);
  writeFileSync(join(archiveDir, `${name}.manifest.tsv`), "path\tsize\tcrc32\n" + [...got].map(([k, v]) => `${k}\t${v.size}\t${v.crc}`).join("\n") + "\n");
  const entries = readMarker(p.root);
  entries.push({ zip: zip.replace(/\\/g, "/"), archivedAt: new Date().toISOString(), members: p.members, files: p.files.length, bytes: p.total, freed: p.freed, trimmed: false });
  writeFileSync(markerFile(p.root), JSON.stringify(entries, null, 2));
  ok(`${name}: ${got.size} files tested and matched`);
  zipped.push(p);
}

// ---------- apply, phase 2: move the verified groups' media and working files to the Recycle Bin ----------
console.log(bold(`\nRecycle Bin: ${zipped.length} verified group(s), ${GB(zipped.reduce((n, p) => n + p.freed, 0))}`));
const bin = binState() ?? fail("couldn't read the Recycle Bin's size limit on C:, so nothing was recycled (the zips are kept; run --apply again).");
info(`bin on C: holds ${GB(bin.used)} of its ${GB(bin.cap)} limit`);
let used = bin.used;
let freedAll = 0;
let done = 0;

for (const p of zipped) {
  if (used + p.freed > bin.cap * 0.95) {
    warn(`the Recycle Bin would pass 95% of its limit with ${p.root} (${GB(p.freed)}). Empty it (that confirms the deletions so far), then run npm run archive -- --apply again; the remaining ${zipped.length - done} group(s) are zipped and reuse their zips.`);
    break;
  }
  const keep = p.files.filter((f) => keepLocally(f.rel, f.size)).map((f) => f.rel);
  const roots = p.members.flatMap((s) => [`episodes/${s}`, `public/episodes/${s}`, `out/${s}`]);
  const units = recycleUnits(p.drop.map((f) => f.rel), keep, roots);
  const left = recycle(units.map((u) => join(ROOT, u)));
  if (left.length) fail(`${p.root}: ${left.length} item(s) weren't moved to the Recycle Bin (nothing was deleted permanently):\n  ${left.slice(0, 10).join("\n  ")}`);
  for (const s of p.members) areas(s).forEach((a, k) => pruneEmpty(a, k > 0)); // empty folders only; episodes/<slug>/ stays
  used += p.freed;
  freedAll += p.freed;
  done++;
  const entries = readMarker(p.root);
  const last = entries.at(-1);
  if (last) Object.assign(last, { trimmed: true, recycledAt: new Date().toISOString() });
  writeFileSync(markerFile(p.root), JSON.stringify(entries, null, 2));
  appendFileSync(log, `| ${localStamp()} | ${p.root} (${p.members.length}) | ${parsePath(last?.zip ?? "").base} | ${p.files.length} | ${GB(p.total)} | ${GB(p.freed)} to Recycle Bin |\n`);
  ok(`${p.root}: ${units.length} item(s), ${GB(p.freed)} to the Recycle Bin`);
}
console.log();
ok(`${done} group(s) archived to ${archiveDir} and trimmed; ${GB(freedAll)} is in the Recycle Bin until you empty it. Restore one with: npm run archive -- --restore <slug>`);
