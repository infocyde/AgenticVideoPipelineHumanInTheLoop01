import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Credit } from "../../src/kit/schema.ts";
import { configSchema } from "./config.ts";
import { backfillEntries, billedUnits, type Budget, budgetIssue, type CostEntry, estimateUsd, readLedger, recordCost, totals } from "./costs.ts";

const prices = { "sync/lipsync-2-pro": 0.08, "kwaivgi/kling-lip-sync": 0.014, "black-forest-labs/flux-3-image": 0.05 };
const budget: Budget = { enabled: true, per_video_usd: 10, per_month_usd: 50, prices };
const e = (over: Partial<CostEntry>): CostEntry => ({ at: "2026-11-10T00:00:00.000Z", slug: "a", tool: "lipsync", model: "sync/lipsync-2-pro", units: 3, unit: "second", usd: 1, ...over });
const now = new Date("2026-11-21T12:00:00Z");

test("estimateUsd prices units, and Kling rounds up to 5 s", () => {
  assert.equal(estimateUsd("sync/lipsync-2-pro", 3, prices), 0.24);
  assert.equal(billedUnits("kwaivgi/kling-lip-sync", 3), 5);
  assert.equal(estimateUsd("kwaivgi/kling-lip-sync", 3, prices), 0.07);
  assert.equal(estimateUsd("unknown/model", 10, prices), 0);
});

test("totals adds up one video and the current month only", () => {
  const all = [e({ usd: 2 }), e({ slug: "b", usd: 3 }), e({ at: "2026-10-30T00:00:00.000Z", usd: 4 })];
  assert.deepEqual(totals(all, "a", now), { video: 6, month: 5 });
  assert.equal(totals(all, "-", now).video, 0);
});

test("budgetIssue stops a call that passes the per-video or monthly cap, never when the budget is off", () => {
  assert.equal(budgetIssue([e({ usd: 9 })], "a", 0.5, budget, now), null);
  assert.match(budgetIssue([e({ usd: 9 })], "a", 2, budget, now) ?? "", /per-video cap of \$10\.00/);
  assert.match(budgetIssue([e({ slug: "b", usd: 49 })], "a", 2, budget, now) ?? "", /monthly cap of \$50\.00/);
  assert.equal(budgetIssue([e({ usd: 99 })], "a", 2, { ...budget, enabled: false }, now), null);
  // a sample run (no episode) only counts against the month
  assert.equal(budgetIssue([e({ slug: "-", usd: 9 })], "-", 2, budget, now), null);
});

test("recordCost appends to the ledger and readLedger skips broken lines", () => {
  const dir = mkdtempSync(join(tmpdir(), "costs-"));
  try {
    const file = join(dir, "ledger.jsonl");
    recordCost({ slug: "a", tool: "lipsync", model: "sync/lipsync-2-pro", units: 3, ref: "p1", usd: 0.24 }, file);
    recordCost({ slug: "", tool: "generate", model: "black-forest-labs/flux-3-image", units: 1, override: "hero shot" }, file);
    const got = readLedger(file);
    assert.equal(got.length, 2);
    assert.equal(got[0].unit, "second");
    assert.equal(got[1].slug, "-");
    assert.equal(got[1].override, "hero shot");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("backfillEntries rebuilds past FLUX stills and lip-syncs from credits, once", () => {
  const credits = [
    {
      slug: "mv",
      entries: [
        { file: "images/x.jpg", title: "t", author: "a", license: "AI-GENERATED", generator: { provider: "replicate", model: "black-forest-labs/flux-3-image", predictionId: "f1", prompt: "", created: "2026-11-01T00:00:00Z" } },
        { file: "clips/y.mp4", title: "t", author: "a", license: "AI-GENERATED", generator: { provider: "replicate", model: "sync/lipsync-2-pro", predictionId: "s1", prompt: "", input: { seconds: 3.5 }, created: "2026-11-07T00:00:00Z" } },
        { file: "clips/z.mp4", title: "t", author: "a", license: "AI-GENERATED", generator: { provider: "grok-imagine", model: "Grok", prompt: "", created: "2026-11-07T00:00:00Z" } },
        { file: "images/w.jpg", title: "t", author: "a", license: "CC BY" },
      ] as Credit[],
    },
  ];
  const got = backfillEntries(credits, new Set(["f1"]), prices);
  assert.equal(got.length, 1);
  assert.equal(got[0].tool, "lipsync");
  assert.equal(got[0].usd, 0.28);
  assert.equal(got[0].backfilled, true);
});

test("config.yaml budget defaults: on, with caps and a price table", () => {
  const b = configSchema.parse({}).budget;
  assert.equal(b.enabled, true);
  assert.ok(b.per_video_usd > 0 && b.per_month_usd > 0);
  assert.equal(b.prices["sync/lipsync-2-pro"], 0.08);
});
