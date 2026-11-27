import assert from "node:assert/strict";
import { test } from "node:test";
import { isNumberWord, keywordFlags, missingKeywords } from "./captionStyle.ts";

const w = (text: string) => text.split(" ").map((word) => ({ word }));

test("isNumberWord: digits, number words, hyphenated numbers and later ordinals", () => {
  for (const yes of ["2028", "10B", "90%", "eight", "twenty-three", "twenty-first", "fourteenth", "billion", "Hundred,", "percent.", "twentieth"]) assert.ok(isNumberWord(yes), yes);
  for (const no of ["first", "second", "third", "one-sided", "Estonia", "often", "tone", "-", ""]) assert.ok(!isNumberWord(no), no);
});

test("keywordFlags: numbers only when asked; phrases match every occurrence, prefix on the last word", () => {
  const words = w("Foreign Minister Margus Tsahkna says eight Latvian citizens and Tsahkna's office in twenty twenty-three");
  assert.deepEqual(keywordFlags(words), words.map(() => false));
  const nums = keywordFlags(words, { numbers: true });
  assert.deepEqual(
    words.filter((_, i) => nums[i]).map((x) => x.word),
    ["eight", "twenty", "twenty-three"],
  );
  const named = keywordFlags(words, { keywords: ["Margus Tsahkna", "Tsahkna"] });
  assert.deepEqual(
    words.filter((_, i) => named[i]).map((x) => x.word),
    ["Margus", "Tsahkna", "Tsahkna's"],
  );
  // A two-word phrase doesn't light up its first word on its own.
  const shield = keywordFlags(w("the East Shield and the east coast"), { keywords: ["East Shield"] });
  assert.deepEqual(shield, [false, true, true, false, false, false, false]);
});

test("missingKeywords lists the ones the voiceover never says", () => {
  assert.deepEqual(missingKeywords(w("The GRU ordered it, Estonia says."), ["GRU", "Estonia", "Kaja Kallas"]), ["Kaja Kallas"]);
});
