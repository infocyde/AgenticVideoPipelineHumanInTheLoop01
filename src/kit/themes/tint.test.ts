import assert from "node:assert/strict";
import { test } from "node:test";
import { themes } from "./index.ts";
import { contrast, isLightTheme, parseColor, recolor, TINTS, tintTheme } from "./tint.ts";

test("no tint leaves the theme as it is", () => {
  for (const t of Object.values(themes)) assert.equal(tintTheme(t, undefined), t);
});

test("recolor swaps hex and rgba forms, keeping alpha and leaving other colours alone", () => {
  const map = new Map([["255,214,10", [60, 240, 122] as [number, number, number]]]);
  assert.equal(recolor("0 0 10px rgba(255,214,10,0.35)", map), "0 0 10px rgba(60,240,122,0.35)");
  assert.equal(recolor("rgba(255, 214, 10, 0.5)", map), "rgba(60,240,122, 0.5)");
  assert.equal(recolor("#FFD60A", map), "#3cf07a");
  assert.equal(recolor("linear-gradient(#0a0d12, rgba(10,13,18,0.5))", map), "linear-gradient(#0a0d12, rgba(10,13,18,0.5))");
});

test("every tint on every theme re-colours the accent family and stays readable", () => {
  for (const [id, theme] of Object.entries(themes)) {
    for (const tint of TINTS) {
      const t = tintTheme(theme, tint);
      const where = `${id} + ${tint}`;
      assert.equal(t.id, theme.id, where);
      assert.equal(t.colors.bg, theme.colors.bg, where);
      assert.equal(t.colors.text, theme.colors.text, where);
      assert.notEqual(t.colors.accent, theme.colors.accent, where);
      // Accent (rules, numbers, the chapter count) and highlight (stat values, regions) read as large text on the page.
      assert.ok(contrast(t.colors.accent, t.colors.bg) >= 3, `${where}: accent ${t.colors.accent} on ${t.colors.bg} = ${contrast(t.colors.accent, t.colors.bg).toFixed(2)}`);
      assert.ok(contrast(t.colors.highlight, t.colors.bg) >= 3, `${where}: highlight ${t.colors.highlight} on ${t.colors.bg} = ${contrast(t.colors.highlight, t.colors.bg).toFixed(2)}`);
      // Labels on accent fills (chips, split labels).
      assert.ok(contrast(t.colors.onAccent, t.colors.accent) >= 4.5, `${where}: onAccent ${t.colors.onAccent} on ${t.colors.accent} = ${contrast(t.colors.onAccent, t.colors.accent).toFixed(2)}`);
      // Derived colours follow: the glow no longer carries the old accent.
      const old = parseColor(theme.colors.accent)!.join(",");
      assert.ok(!t.effects.accentGlow(20).replace(/\s/g, "").includes(`(${old},`), `${where}: glow ${t.effects.accentGlow(20)}`);
      for (const g of t.effects.glitchColors) assert.ok(!g.replace(/\s/g, "").includes(`(${old},`), `${where}: glitch ${g}`);
    }
  }
});

test("light themes get the light variants", () => {
  assert.equal(isLightTheme(themes["clean-light"]), true);
  assert.equal(isLightTheme(themes.dispatch), false);
  assert.notEqual(tintTheme(themes["clean-light"], "space").colors.accent, tintTheme(themes.dispatch, "space").colors.accent);
});
