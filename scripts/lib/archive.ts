// Archive rules for npm run archive: which files of an archived episode stay on disk, and how episodes group into one zip.
// An episode and every Short cut from it (its parent chain) are one group, archived together into <parent slug>.zip.
import { extname } from "node:path";

/** Small text files stay on disk after archiving, so similarity review, recon, yt-trends, upload-text and the auto run
 *  still see the episode (episode.json, voiceover.txt, notes.md, upload.json…), and so the zip can be found again. */
export const KEEP_EXT = new Set([".json", ".md", ".txt", ".html", ".htm", ".js", ".mjs", ".css", ".srt", ".vtt", ".yaml", ".yml", ".csv", ".tsv"]);
export const KEEP_MAX_BYTES = 1_000_000;
/** The marker npm run archive writes in the group's parent folder (episodes/<root>/archived.json). */
export const MARKER = "archived.json";

/** Whether a file stays on disk after its group is archived. `rel` is relative to the repo root with forward slashes:
 *  episodes/<slug>/…, public/episodes/<slug>/… or out/<slug>/…. Working files and voice caches always go; otherwise
 *  only small text files stay, and every media file (clips, images, audio, renders, thumbnails) goes. */
export const keepLocally = (rel: string, size: number): boolean => {
  const p = rel.split("/");
  if (p[0] === "episodes" && p[2] === "work") return false;
  if (p[0] === "out" && (p[2] === "voice-cache" || p[2] === "voice")) return false;
  return KEEP_EXT.has(extname(rel).toLowerCase()) && size <= KEEP_MAX_BYTES;
};

type ParentOf = (slug: string) => string | undefined;

/** The top of a slug's parent chain among the episodes that exist (at most 6 deep; loops stop where they repeat). */
export const groupRoot = (slug: string, parentOf: ParentOf, exists: (slug: string) => boolean): string => {
  const seen = new Set<string>([slug]);
  let cur = slug;
  for (let p = parentOf(cur); p && exists(p) && !seen.has(p) && seen.size < 7; p = parentOf(cur)) {
    seen.add(p);
    cur = p;
  }
  return cur;
};

/** Episodes grouped by the top of their parent chain: root slug -> [root, its Shorts…], sorted. */
export const groupSlugs = (slugs: string[], parentOf: ParentOf): Map<string, string[]> => {
  const all = new Set(slugs);
  const groups = new Map<string, string[]>();
  for (const s of [...slugs].sort()) {
    const root = groupRoot(s, parentOf, (x) => all.has(x));
    groups.set(root, [...(groups.get(root) ?? []), s]);
  }
  return groups;
};

const dirOf = (rel: string) => (rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "");

/** What to send to the Recycle Bin: each dropped file, or its highest folder (below its episode folder in `roots`)
 *  that holds no kept file, so a whole work/ or clips/ folder is one Recycle Bin item. The roots themselves never go. */
export const recycleUnits = (drop: string[], keep: string[], roots: string[]): string[] => {
  const keptDirs = new Set<string>();
  for (const k of keep) for (let d = dirOf(k); d; d = dirOf(d)) keptDirs.add(d);
  const units = new Set<string>();
  for (const f of drop) {
    const root = roots.find((r) => f.startsWith(`${r}/`));
    let unit = f;
    for (let d = dirOf(f); root && d.length > root.length && !keptDirs.has(d); d = dirOf(d)) unit = d;
    units.add(unit);
  }
  return [...units].sort();
};

/** Parse `7z l -slt -ba` output into path (forward slashes) -> { size, crc }, files only. */
export const parse7zList = (text: string): Map<string, { size: number; crc: string }> => {
  const files = new Map<string, { size: number; crc: string }>();
  for (const block of text.split(/\r?\n\r?\n/)) {
    const f: Record<string, string> = {};
    for (const line of block.split(/\r?\n/)) {
      const m = /^(\w[\w ]*?) = (.*)$/.exec(line);
      if (m) f[m[1]] = m[2];
    }
    if (!f.Path || f.Folder === "+" || f.Attributes?.startsWith("D")) continue;
    files.set(f.Path.replace(/\\/g, "/"), { size: Number(f.Size ?? 0), crc: f.CRC ?? "" });
  }
  return files;
};

/** Differences between the files meant for a zip and what the zip lists (missing, wrong size, extra). Empty = match. */
export const compareZip = (want: { rel: string; size: number }[], got: Map<string, { size: number }>): string[] => {
  const problems: string[] = [];
  const wanted = new Set<string>();
  for (const w of want) {
    wanted.add(w.rel);
    const g = got.get(w.rel);
    if (!g) problems.push(`missing from zip: ${w.rel}`);
    else if (g.size !== w.size) problems.push(`size differs: ${w.rel} (disk ${w.size}, zip ${g.size})`);
  }
  for (const k of got.keys()) if (!wanted.has(k)) problems.push(`unexpected in zip: ${k}`);
  return problems;
};
