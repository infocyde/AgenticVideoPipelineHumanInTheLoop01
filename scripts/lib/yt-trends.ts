// Pure helpers for npm run yt-trends (scripts/yt-trends.ts): search filters, suggestion parsing, the scores and the
// channel gates. No I/O here, so the tests can run them directly.

export type Period = "today" | "week" | "month";

/** YouTube search `sp` filters: sort by view count, uploaded within the period (videos only). */
export const PERIOD_SP: Record<Period, string> = {
  today: "CAMSBAgCEAE",
  week: "CAMSBAgDEAE",
  month: "CAMSBAgEEAE",
};

export const isPeriod = (s: string): s is Period => s in PERIOD_SP;

/** Search-results URL for the most-viewed videos of the period. */
export const searchUrl = (term: string, period: Period) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(term)}&sp=${encodeURIComponent(PERIOD_SP[period])}`;

/** suggestqueries (client=firefox, ds=yt) returns ["<term>", ["suggestion", …], …]; anything else is no suggestions. */
export function parseSuggestions(body: string): string[] {
  try {
    const j = JSON.parse(body) as unknown;
    if (Array.isArray(j) && Array.isArray(j[1])) return (j[1] as unknown[]).filter((s): s is string => typeof s === "string");
  } catch {
    /* not JSON: YouTube changed the endpoint or blocked us */
  }
  return [];
}

/** CLAUDE.md rule 12: never open or cite these. Matched on the channel name and handle. */
const BLOCKED_CHANNEL = /al[\s-]?jazeera|\baj\+|@ajplus|@aljazeera/i;
export const isBlockedChannel = (...names: (string | undefined)[]) => names.some((n) => !!n && BLOCKED_CHANNEL.test(n));

/** Adversary state media (CLAUDE.md rule 9): shown, but flagged so a blurb attributes them as official claims. */
const STATE_MEDIA = /\b(cgtn|cctv|xinhua|global times|rt( news| america| documentary)?|tass|press ?tv|kcna|sputnik)\b/i;
export const isStateMedia = (...names: (string | undefined)[]) => names.some((n) => !!n && STATE_MEDIA.test(n.trim()));

/** Views per hour since upload; undefined without a timestamp or with a future one. */
export function viewsPerHour(views: number | undefined, uploadedSec: number | undefined, nowMs = Date.now()): number | undefined {
  if (views == null || !uploadedSec) return undefined;
  const hours = (nowMs / 1000 - uploadedSec) / 3600;
  if (hours <= 0) return undefined;
  return views / Math.max(hours, 1); // the first hour counts as one, so a 5-minute-old upload doesn't explode
}

/** Views divided by the channel's subscribers: well above 1 means the topic carried the video, not the channel. */
export function subsRatio(views: number | undefined, subscribers: number | undefined): number | undefined {
  if (views == null || !subscribers) return undefined;
  return views / subscribers;
}

/** 23.4 -> "23×", 1.53 -> "1.5×", 0.083 -> "0.08×". */
export function ratioText(r: number | undefined): string {
  if (r == null || !Number.isFinite(r)) return "?";
  if (r >= 10) return `${Math.round(r)}×`;
  if (r >= 1) return `${r.toFixed(1)}×`;
  return `${r.toFixed(2)}×`;
}

/** 1234 -> "1.2K", 2_870_000 -> "2.9M". */
export function compact(n: number | undefined): string {
  if (n == null || !Number.isFinite(n)) return "?";
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${+(n / 1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/** Age from a Unix timestamp: "5 h", "3 d". */
export function age(uploadedSec: number | undefined, nowMs = Date.now()): string {
  if (!uploadedSec) return "?";
  const h = (nowMs / 1000 - uploadedSec) / 3600;
  if (h < 1) return "<1 h";
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} d`;
}

/** 67 -> "1:07", 3725 -> "1:02:05". */
export function duration(sec: number | undefined): string {
  if (sec == null) return "?";
  const s = Math.round(sec);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return hh ? `${hh}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
