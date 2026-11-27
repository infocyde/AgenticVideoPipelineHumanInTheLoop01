import assert from "node:assert/strict";
import { test } from "node:test";
import {
  age,
  compact,
  duration,
  isBlockedChannel,
  isStateMedia,
  parseSuggestions,
  PERIOD_SP,
  ratioText,
  searchUrl,
  subsRatio,
  viewsPerHour,
} from "./yt-trends.ts";

test("sp filters decode to sort-by-views + upload date + videos only", () => {
  // protobuf: 08 03 = sort by view count; 12 04 { 08 <date> 10 01 } = upload date, type video
  const date = { today: 2, week: 3, month: 4 } as const;
  for (const [p, sp] of Object.entries(PERIOD_SP)) {
    assert.deepEqual([...Buffer.from(sp, "base64")], [0x08, 0x03, 0x12, 0x04, 0x08, date[p as keyof typeof date], 0x10, 0x01]);
  }
});

test("searchUrl encodes the term and the filter", () => {
  assert.equal(searchUrl("dark eagle & co", "week"), "https://www.youtube.com/results?search_query=dark%20eagle%20%26%20co&sp=CAMSBAgDEAE");
});

test("parseSuggestions", () => {
  assert.deepEqual(parseSuggestions('["dark eagle",["dark eagle missile","dark eagle hypersonic"],[],{}]'), ["dark eagle missile", "dark eagle hypersonic"]);
  assert.deepEqual(parseSuggestions('["huawei verdict",[]]'), []);
  assert.deepEqual(parseSuggestions("<html>blocked</html>"), []);
});

test("blocked channels (rule 12) and state media (rule 9)", () => {
  assert.ok(isBlockedChannel("Al Jazeera English"));
  assert.ok(isBlockedChannel(undefined, "@aljazeeraenglish"));
  assert.ok(isBlockedChannel("AJ+"));
  assert.ok(!isBlockedChannel("Sandboxx", "@sandboxx"));
  assert.ok(isStateMedia("CGTN America"));
  assert.ok(isStateMedia("RT"));
  assert.ok(isStateMedia("Press TV"));
  assert.ok(!isStateMedia("Sport Report"));
  assert.ok(!isStateMedia("Task & Purpose"));
});

test("scores", () => {
  const now = 1_800_000_000_000;
  const upl = now / 1000 - 10 * 3600; // 10 h ago
  assert.equal(viewsPerHour(50_000, upl, now), 5_000);
  assert.equal(viewsPerHour(500, now / 1000 - 60, now), 500); // first hour counts as one
  assert.equal(viewsPerHour(500, undefined, now), undefined);
  assert.equal(subsRatio(237_401, 2_870_000)?.toFixed(3), "0.083");
  assert.equal(subsRatio(1000, 0), undefined);
  assert.equal(age(upl, now), "10 h");
  assert.equal(age(now / 1000 - 72 * 3600, now), "3 d");
});

test("formatting", () => {
  assert.equal(compact(1234), "1.2K");
  assert.equal(compact(2_870_000), "2.9M");
  assert.equal(compact(999), "999");
  assert.equal(compact(undefined), "?");
  assert.equal(duration(67), "1:07");
  assert.equal(duration(3725), "1:02:05");
  assert.equal(ratioText(23.4), "23×");
  assert.equal(ratioText(1.53), "1.5×");
  assert.equal(ratioText(0.083), "0.08×");
  assert.equal(ratioText(undefined), "?");
});
