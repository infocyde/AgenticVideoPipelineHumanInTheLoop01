// Caption looks and keyword highlighting (episode.json `captions`). Pure, so it's tested on its own; components/Chrome.tsx
// draws from it.
import { norm } from "./timing";

export const CAPTION_STYLES = ["classic", "pop", "line"] as const;
export type CaptionStyle = (typeof CAPTION_STYLES)[number];

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["hundred", "thousand", "million", "billion", "trillion", "percent"];
// Ordinals from "fourth" up ("November fourteenth", "twenty-third"); "first", "second" and "third" are too often plain words.
const ORDINALS = ["fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "thirtieth", "fortieth", "fiftieth", "sixtieth", "seventieth", "eightieth", "ninetieth", "hundredth", "thousandth", "millionth", "billionth"];
const NUMBER_WORDS = new Set([...UNITS, ...TENS, ...SCALES, ...ORDINALS]);
/** Ordinals after a tens word: "twenty-first", "thirty-second". */
const LATE_ORDINALS = new Set(["first", "second", "third"]);

/** True for a spoken number: digits ("2028", "10B", "90%") or number words, hyphenated ones included ("twenty-three"). */
export const isNumberWord = (word: string) => {
  if (/\d/.test(word)) return true;
  const parts = word.toLowerCase().split(/[-‐-―]/).map(norm).filter(Boolean);
  if (!parts.length) return false;
  return parts.every((p, i) => NUMBER_WORDS.has(p) || (i > 0 && LATE_ORDINALS.has(p) && TENS.includes(parts[i - 1])));
};

/**
 * Which words of the voiceover get the keyword colour: spoken numbers (with `numbers`) and every occurrence of each
 * phrase in `keywords` (names, places; matched word by word like a cue, case- and accent-insensitive, and the
 * last word may be a prefix, so "Tsahkna" also catches "Tsahkna's").
 */
export const keywordFlags = (words: { word: string }[], opts: { numbers?: boolean; keywords?: string[] } = {}): boolean[] => {
  const flags = words.map((w) => !!opts.numbers && isNumberWord(w.word));
  const tokens = words.map((w) => norm(w.word));
  for (const phrase of opts.keywords ?? []) {
    const target = phrase.split(/\s+/).map(norm).filter(Boolean);
    if (!target.length) continue;
    const last = target.length - 1;
    for (let i = 0; i + last < tokens.length; i++) {
      if (target.every((t, j) => (j === last ? tokens[i + j].startsWith(t) : tokens[i + j] === t))) for (let j = 0; j <= last; j++) flags[i + j] = true;
    }
  }
  return flags;
};

/** Keywords that never occur in the voiceover (a typo, or a name the script spells differently). */
export const missingKeywords = (words: { word: string }[], keywords: string[] = []) =>
  keywords.filter((k) => !keywordFlags(words, { keywords: [k] }).some(Boolean));
