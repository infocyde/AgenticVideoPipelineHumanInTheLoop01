// The cost ledger: every paid API call (FLUX stills, lip-sync, cloud voices) is logged to costs/ledger.jsonl with an
// estimated price from config.yaml `budget.prices`, and checked against the per-video and per-month caps before it runs.
// Replicate's API doesn't report what a prediction cost, so these are estimates: edit the prices when you know better.
// Override a cap for one run with --over-budget "<reason>" (logged with the entry).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Credit } from "../../src/kit/schema.ts";
import { loadConfig } from "./config.ts";
import { fail, ROOT, warn } from "./util.ts";

export const LEDGER = join(ROOT, "costs", "ledger.jsonl");

/** What each model is billed by. Kling bills in 5-second steps. */
export const UNITS: Record<string, "second" | "image" | "gpu-second" | "character" | "megapixel"> = {
  "sync/lipsync-2-pro": "second",
  "kwaivgi/kling-lip-sync": "second",
  "bytedance/omni-human-1.5": "second",
  "kwaivgi/kling-avatar-v2": "second",
  "kwaivgi/kling-avatar-v2:pro": "second",
  "black-forest-labs/flux-3-image": "image",
  "qwen/qwen3-tts": "gpu-second",
  elevenlabs: "character",
  "fal-ai/topaz/upscale/video": "second",
  "fal-ai/seedvr/upscale/video": "megapixel",
};

export type CostEntry = {
  at: string; // ISO time
  slug: string; // the episode, or "-" for a run outside one (a sample)
  tool: string; // npm run <tool>
  model: string;
  units: number;
  unit: string;
  usd: number; // estimate
  ref?: string; // prediction id or request id
  override?: string; // --over-budget reason, when the run went past a cap
  backfilled?: boolean; // reconstructed from credits.json by `npm run costs -- --backfill`
};

export type Budget = { enabled: boolean; per_video_usd: number; per_month_usd: number; prices: Record<string, number> };

/** Billed units: Kling rounds up to the next 5 s. */
export const billedUnits = (model: string, units: number) => (model === "kwaivgi/kling-lip-sync" ? Math.ceil(units / 5) * 5 : units);

/** Estimated USD for `units` of `model`, from the price table (0 when the model has no price). */
export const estimateUsd = (model: string, units: number, prices: Record<string, number>) => Math.round(billedUnits(model, units) * (prices[model] ?? 0) * 10000) / 10000;

export const readLedger = (file = LEDGER): CostEntry[] =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .flatMap((l) => {
          try {
            return [JSON.parse(l) as CostEntry];
          } catch {
            return [];
          }
        })
    : [];

const month = (iso: string) => iso.slice(0, 7);
const sum = (xs: CostEntry[]) => Math.round(xs.reduce((a, e) => a + (e.usd || 0), 0) * 100) / 100;

/** Spend so far on this video and in this calendar month (UTC). */
export const totals = (entries: CostEntry[], slug: string, now: Date) => ({
  video: sum(entries.filter((e) => e.slug === slug && slug !== "-")),
  month: sum(entries.filter((e) => month(e.at) === month(now.toISOString()))),
});

/** Why this call would go past a cap (null if it fits, or the budget is off). */
export const budgetIssue = (entries: CostEntry[], slug: string, estimate: number, budget: Budget, now = new Date()): string | null => {
  if (!budget.enabled) return null;
  const t = totals(entries, slug, now);
  const f = (n: number) => `$${n.toFixed(2)}`;
  if (slug !== "-" && t.video + estimate > budget.per_video_usd)
    return `this call (~${f(estimate)}) would take ${slug} to ${f(t.video + estimate)}, over the per-video cap of ${f(budget.per_video_usd)} (config.yaml budget.per_video_usd).`;
  if (t.month + estimate > budget.per_month_usd)
    return `this call (~${f(estimate)}) would take this month to ${f(t.month + estimate)}, over the monthly cap of ${f(budget.per_month_usd)} (config.yaml budget.per_month_usd).`;
  return null;
};

/**
 * Before a paid call: estimate it and check the caps. Stops the run when it would go past one, unless --over-budget
 * "<reason>" was given. Returns the estimate and the override reason (if any) to pass to `recordCost`.
 */
export const guardBudget = (slug: string | undefined, model: string, units: number, overBudget: unknown): { estimate: number; override?: string } => {
  const budget = loadConfig().budget;
  const estimate = estimateUsd(model, units, budget.prices);
  const issue = budgetIssue(readLedger(), slug ?? "-", estimate, budget);
  if (!issue) return { estimate };
  if (overBudget === undefined) fail(`Budget: ${issue}\n  Run it anyway with --over-budget "<reason>" (logged), or raise the cap in config.yaml.`);
  const override = typeof overBudget === "string" && overBudget.trim() ? overBudget.trim() : "no reason given";
  warn(`Budget: ${issue} Going ahead (--over-budget: ${override}).`);
  return { estimate, override };
};

/** After a paid call: append it to the ledger, priced from the actual units used. Never fails the run. */
export const recordCost = (e: Omit<CostEntry, "at" | "usd" | "unit"> & { usd?: number }, file = LEDGER) => {
  try {
    const budget = loadConfig().budget;
    const entry: CostEntry = { at: new Date().toISOString(), unit: UNITS[e.model] ?? "unit", usd: e.usd ?? estimateUsd(e.model, e.units, budget.prices), ...e, slug: e.slug || "-" };
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, JSON.stringify(entry) + "\n");
    return entry;
  } catch (err) {
    warn(`couldn't write the cost ledger: ${(err as Error).message}`);
    return null;
  }
};

/** Ledger entries for past paid media, reconstructed from credits.json (skips predictions already in the ledger). */
export const backfillEntries = (credits: { slug: string; entries: Credit[] }[], known: Set<string>, prices: Record<string, number>): CostEntry[] =>
  credits.flatMap(({ slug, entries }) =>
    entries.flatMap((c) => {
      const g = c.generator;
      if (!g || g.provider !== "replicate" || !(g.model in UNITS) || (g.predictionId && known.has(g.predictionId))) return [];
      const units = UNITS[g.model] === "image" ? 1 : Number((g.input as { seconds?: number } | undefined)?.seconds ?? 0);
      if (!units) return [];
      const tool = UNITS[g.model] === "image" ? "generate" : "lipsync";
      return [{ at: g.created, slug, tool, model: g.model, units, unit: UNITS[g.model], usd: estimateUsd(g.model, units, prices), ref: g.predictionId, backfilled: true }];
    }),
  );

/** Path relative to the repo, for messages. */
export const ledgerRel = () => join("costs", "ledger.jsonl");
