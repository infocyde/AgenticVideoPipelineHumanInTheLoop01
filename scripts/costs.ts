// Spend on paid API calls, from the cost ledger (costs/ledger.jsonl; estimates from config.yaml budget.prices).
//   npm run costs                 this month and the last few, the videos that cost the most, runs that went over a cap
//   npm run costs -- <slug>       one video's calls
//   npm run costs -- --backfill   add past FLUX stills and lip-sync clips from every credits.json (estimates, marked
//                                 backfilled; cloud voice runs before the ledger existed aren't recorded anywhere)
import { existsSync, readdirSync, readFileSync, appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Credit } from "../src/kit/schema.ts";
import { loadConfig } from "./lib/config.ts";
import { backfillEntries, LEDGER, ledgerRel, readLedger, totals } from "./lib/costs.ts";
import { info, ok, parseArgs, ROOT } from "./lib/util.ts";

const { positional, flags } = parseArgs();
const budget = loadConfig().budget;
const usd = (n: number) => `$${n.toFixed(2)}`;

if (flags.backfill) {
  const dir = join(ROOT, "public", "episodes");
  const credits = existsSync(dir)
    ? readdirSync(dir)
        .filter((s) => existsSync(join(dir, s, "credits.json")))
        .map((slug) => ({ slug, entries: JSON.parse(readFileSync(join(dir, slug, "credits.json"), "utf8")) as Credit[] }))
    : [];
  const known = new Set(readLedger().flatMap((e) => (e.ref ? [e.ref] : [])));
  const add = backfillEntries(credits, known, budget.prices).sort((a, b) => a.at.localeCompare(b.at));
  if (add.length) {
    mkdirSync(dirname(LEDGER), { recursive: true });
    appendFileSync(LEDGER, add.map((e) => JSON.stringify(e)).join("\n") + "\n");
  }
  ok(`backfilled ${add.length} past call(s), ~${usd(add.reduce((a, e) => a + e.usd, 0))}, into ${ledgerRel()} (cloud voice runs from before the ledger can't be recovered)`);
}

const all = readLedger();
if (!all.length) {
  info(`no paid calls logged yet (${ledgerRel()}). Run with --backfill to add past FLUX stills and lip-sync clips from the credits.`);
  process.exit(0);
}
const now = new Date();
const thisMonth = now.toISOString().slice(0, 7);
const cap = budget.enabled ? "" : "  (budget caps are OFF: config.yaml budget.enabled)";

const slug = positional[0];
if (slug) {
  const mine = all.filter((e) => e.slug === slug);
  console.log(`\n${slug}: ${usd(totals(all, slug, now).video)} of the ${usd(budget.per_video_usd)} per-video cap, ${mine.length} paid call(s)${cap}\n`);
  for (const e of mine) console.log(`  ${e.at.slice(0, 16).replace("T", " ")}  ${e.tool.padEnd(8)} ${e.model.padEnd(32)} ${String(e.units).padStart(7)} ${e.unit.padEnd(10)} ${usd(e.usd).padStart(7)}${e.override ? `  OVER BUDGET: ${e.override}` : ""}${e.backfilled ? "  (backfilled)" : ""}`);
  process.exit(0);
}

const byMonth = new Map<string, number>();
for (const e of all) byMonth.set(e.at.slice(0, 7), (byMonth.get(e.at.slice(0, 7)) ?? 0) + e.usd);
console.log(`\nSpend on paid calls (estimates; prices in config.yaml budget.prices)${cap}\n`);
for (const [m, v] of [...byMonth].sort().slice(-6)) console.log(`  ${m}  ${usd(v).padStart(9)}${m === thisMonth ? `  of the ${usd(budget.per_month_usd)} monthly cap` : ""}`);

const byModel = new Map<string, number>();
for (const e of all.filter((e) => e.at.startsWith(thisMonth))) byModel.set(e.model, (byModel.get(e.model) ?? 0) + e.usd);
if (byModel.size) {
  console.log(`\nThis month by model`);
  for (const [m, v] of [...byModel].sort((a, b) => b[1] - a[1])) console.log(`  ${m.padEnd(34)} ${usd(v).padStart(8)}`);
}

const byVideo = new Map<string, number>();
for (const e of all.filter((e) => e.slug !== "-")) byVideo.set(e.slug, (byVideo.get(e.slug) ?? 0) + e.usd);
console.log(`\nMost expensive videos (per-video cap ${usd(budget.per_video_usd)})`);
for (const [s, v] of [...byVideo].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${s.padEnd(52)} ${usd(v).padStart(8)}${v > budget.per_video_usd ? "  over the cap" : ""}`);

const overs = all.filter((e) => e.override);
if (overs.length) {
  console.log(`\nRuns that went past a cap (--over-budget)`);
  for (const e of overs.slice(-10)) console.log(`  ${e.at.slice(0, 10)}  ${e.slug}  ${e.model}  ${usd(e.usd)}  "${e.override}"`);
}
console.log("");
