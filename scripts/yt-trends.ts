// What's moving on YouTube for a few search terms, without a browser or an API key (the yt-trends skill; recon and
// recon light can use it for their YouTube line too). Read-only: yt-dlp reads search results and video pages, and
// YouTube's public suggestion endpoint says what people type after each term.
//
// Usage:
//   npm run yt-trends -- "<term>" ["<term>" …] [--period today|week|month] [--top 5] [--deep 3] [--json <file>]
//
// For each term:
//   - suggestions: what YouTube's search box offers after the term (none = nobody searches it yet)
//   - the --top most-viewed videos uploaded in --period (default: week): title, channel, views, length, link
//   - for the first --deep of them, the full page: subscribers, age, views per hour, and views ÷ subscribers
//     (well above 1× means the topic carried the video, not the channel's size)
// Channels on CLAUDE.md rule 12's blocked list are dropped before anything is opened; adversary state media are
// flagged [state media]. Titles and view counts are leads, never facts (rule 2).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { isBlocked } from "./lib/youtube.ts";
import {
  age,
  compact,
  duration,
  isBlockedChannel,
  isPeriod,
  isStateMedia,
  parseSuggestions,
  type Period,
  ratioText,
  searchUrl,
  subsRatio,
  viewsPerHour,
} from "./lib/yt-trends.ts";
import { fail, info, parseArgs, ROOT, venvPython, warn } from "./lib/util.ts";

const usage = 'npm run yt-trends -- "<term>" ["<term>" …] [--period today|week|month] [--top 5] [--deep 3] [--json <file>]';
const { positional: terms, flags } = parseArgs();
if (!terms.length) fail(`Give at least one search term.\n  usage: ${usage}`);

const periodArg = String(flags.period ?? "week");
const period: Period = isPeriod(periodArg) ? periodArg : fail(`--period must be today, week or month.\n  usage: ${usage}`);
const int = (k: string, d: number, max: number) => {
  const n = flags[k] === undefined ? d : Number(flags[k]);
  if (!Number.isInteger(n) || n < 0 || n > max) fail(`--${k} must be a whole number from 0 to ${max}.`);
  return n;
};
const top = Math.max(1, int("top", 5, 20));
const deep = Math.min(int("deep", 3, 10), top);

const py = venvPython();
if (!existsSync(py)) fail("Run npm run setup:align (installs yt-dlp into .venv)");
const BLOCKED = "YouTube is blocking requests from this machine; try later or `npm run youtube -- --update`";
const pause = (ms = 1000) => new Promise((r) => setTimeout(r, ms));

/** Same politeness as npm run youtube: 1 s between requests, Node for YouTube's JavaScript, English pages. */
function ytdlp(args: string[]) {
  const r = spawnSync(py, ["-m", "yt_dlp", "--js-runtimes", "node", "--sleep-requests", "1", "--no-warnings", "--extractor-args", "youtube:lang=en", ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  const stderr = r.stderr ?? "";
  if (isBlocked(stderr)) fail(BLOCKED);
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr };
}

async function suggestions(term: string): Promise<string[]> {
  const u = new URL("https://suggestqueries.google.com/complete/search");
  u.search = new URLSearchParams({ client: "firefox", ds: "yt", q: term }).toString();
  try {
    const res = await fetch(u, { headers: { "User-Agent": "BriefKit/1.0 (yt-trends)" } });
    return parseSuggestions(await res.text());
  } catch (e) {
    warn(`suggestions for "${term}" failed: ${(e as Error).message}`);
    return [];
  }
}

type Flat = { id: string; title?: string; channel?: string; uploader?: string; uploader_id?: string; view_count?: number; duration?: number };

const incomplete = (es: Flat[]) => es.filter((e) => !(e.channel || e.uploader || e.uploader_id) || e.view_count == null).length;

/**
 * The most-viewed videos of the period (a few extra, so dropped channels don't leave the list short). YouTube
 * serves results in two layouts at random and one leaves out channel and views, so an incomplete list is
 * fetched once more and the more complete of the two is kept.
 */
async function search(term: string): Promise<Flat[] | undefined> {
  let best: Flat[] | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await pause(1500);
    const r = ytdlp(["--flat-playlist", "--playlist-end", String(top + 5), "-J", searchUrl(term, period)]);
    if (r.status !== 0) {
      warn(`search failed for "${term}": ${r.stderr.trim().split(/\r?\n/).slice(-1)[0] ?? ""}`);
      continue;
    }
    const es = ((JSON.parse(r.stdout) as { entries?: Flat[] }).entries ?? []).filter((e) => e?.id && e.title);
    if (!best || incomplete(es) < incomplete(best)) best = es;
    if (!incomplete(best)) break;
  }
  return best;
}
type Full = { timestamp?: number; channel_follower_count?: number; view_count?: number };
type Row = {
  id: string;
  url: string;
  title: string;
  channel: string;
  handle?: string;
  views?: number;
  seconds?: number;
  stateMedia: boolean;
  subscribers?: number;
  uploaded?: string;
  ageText?: string;
  perHour?: number;
  ratio?: number;
};

const results: { term: string; period: Period; suggestions: string[]; videos: Row[]; dropped: string[] }[] = [];

for (const [i, term] of terms.entries()) {
  if (i) await pause();
  info(`"${term}" · most viewed, uploaded ${period === "today" ? "today" : `this ${period}`}`);
  const sugg = await suggestions(term);

  const entries = await search(term);
  if (!entries) {
    results.push({ term, period, suggestions: sugg, videos: [], dropped: [] });
    continue;
  }
  const dropped: string[] = [];
  const videos: Row[] = [];
  // YouTube's view-count sort is only roughly ordered: sort again, unknown counts last.
  const byViews = [...entries].sort((a, b) => (b.view_count ?? -1) - (a.view_count ?? -1));
  for (const e of byViews) {
    if (isBlockedChannel(e.channel, e.uploader_id, e.uploader)) {
      dropped.push(e.channel ?? e.uploader_id ?? "?");
      continue;
    }
    if (videos.length >= top) continue; // keep counting dropped ones
    videos.push({
      id: e.id,
      url: `https://www.youtube.com/watch?v=${e.id}`,
      title: e.title!.replace(/\s+/g, " ").trim(),
      channel: e.channel ?? e.uploader ?? "?",
      handle: e.uploader_id,
      views: e.view_count,
      seconds: e.duration,
      stateMedia: isStateMedia(e.channel, e.uploader_id),
    });
  }

  for (const v of videos.slice(0, deep)) {
    // Rule 12: a video whose channel we couldn't read might be a blocked outlet's, so it's never opened.
    if (v.channel === "?" && !v.handle) continue;
    const full = ytdlp(["-J", "--skip-download", v.url]);
    if (full.status !== 0) continue;
    const f = JSON.parse(full.stdout) as Full;
    v.views = f.view_count ?? v.views;
    v.subscribers = f.channel_follower_count;
    if (f.timestamp) v.uploaded = new Date(f.timestamp * 1000).toISOString();
    v.ageText = age(f.timestamp);
    v.perHour = viewsPerHour(v.views, f.timestamp);
    v.ratio = subsRatio(v.views, v.subscribers);
  }
  results.push({ term, period, suggestions: sugg, videos, dropped });

  // Print as we go, so a long run shows progress.
  console.log(`\n## ${term}`);
  console.log(`  suggests: ${sugg.length ? sugg.slice(0, 6).map((s) => `"${s}"`).join(", ") + (sugg.length > 6 ? ` (+${sugg.length - 6})` : "") : "none (not searched yet)"}`);
  if (!videos.length) console.log("  no videos in this period");
  for (const [n, v] of videos.entries()) {
    const deepBits = v.ageText
      ? ` · ${v.ageText} old · ${compact(v.perHour)}/h · subs ${compact(v.subscribers)} · ${ratioText(v.ratio)} subs`
      : "";
    console.log(`  ${n + 1}. ${compact(v.views)} views · ${duration(v.seconds)}${deepBits} · ${v.channel}${v.stateMedia ? " [state media]" : ""}`);
    console.log(`     ${v.title}`);
    console.log(`     ${v.url}`);
  }
  if (dropped.length) console.log(`  dropped (blocked outlet, rule 12): ${dropped.length}`);
}

if (typeof flags.json === "string") {
  const out = resolve(ROOT, flags.json);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ ran: new Date().toISOString(), period, top, deep, results }, null, 2) + "\n");
  info(`saved ${out}`);
}
