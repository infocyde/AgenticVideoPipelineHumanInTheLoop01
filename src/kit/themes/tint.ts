// Lane tints (episode.json `tint`): re-colour any theme's accent family for a story's lane, so one theme (e.g.
// `dispatch`) keeps its layout and type but looks different per story. The accent, highlight and accentDeep colours
// are swapped everywhere the theme uses them (its colours, map, glows, glitch colours, gradients), whatever the form
// (#hex or rgb()/rgba()), so derived colours follow. Light themes get darker variants so text stays readable.
import type { Theme } from "./types";

export const TINTS = ["military", "space", "cyber", "ai", "danger"] as const;
export type Tint = (typeof TINTS)[number];

type Palette = { accent: string; highlight: string; accentDeep: string; onAccent: string };

/** Per lane: colours for dark themes and for light ones (picked by the theme's background). */
export const TINT_PALETTES: Record<Tint, { dark: Palette; light: Palette }> = {
  // Amber on olive.
  military: {
    dark: { accent: "#f2a93b", highlight: "#c9d67e", accentDeep: "#3d4420", onAccent: "#0b0d08" },
    light: { accent: "#8f5600", highlight: "#4e6118", accentDeep: "#ddd5a8", onAccent: "#ffffff" },
  },
  // Cyan on deep blue.
  space: {
    dark: { accent: "#3fd4ff", highlight: "#a3bcff", accentDeep: "#0c1f55", onAccent: "#04101c" },
    light: { accent: "#0062a3", highlight: "#2a3fa8", accentDeep: "#b9d2f2", onAccent: "#ffffff" },
  },
  // Terminal green.
  cyber: {
    dark: { accent: "#3cf07a", highlight: "#d4ff7a", accentDeep: "#0d3a1f", onAccent: "#04120a" },
    light: { accent: "#0a7a37", highlight: "#1a6152", accentDeep: "#c2e8cf", onAccent: "#ffffff" },
  },
  // Violet and orchid.
  ai: {
    dark: { accent: "#a98bff", highlight: "#ff9ef0", accentDeep: "#2e1a66", onAccent: "#0c0618" },
    light: { accent: "#6236c9", highlight: "#9c2385", accentDeep: "#d8cbfb", onAccent: "#ffffff" },
  },
  // Alarm red and amber.
  danger: {
    dark: { accent: "#ff3b3b", highlight: "#ffb22e", accentDeep: "#6e0f12", onAccent: "#140406" },
    light: { accent: "#c01b1b", highlight: "#9e4a00", accentDeep: "#f3c4c4", onAccent: "#ffffff" },
  },
};

type RGB = [number, number, number];
const hexToRgb = (hex: string): RGB | null => {
  const h = hex.replace("#", "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) return null;
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** "#rrggbb" or "rgb(a)(r, g, b, …)" -> [r, g, b]; null for anything else. */
export const parseColor = (c: string): RGB | null => {
  const t = c.trim();
  if (t.startsWith("#")) return hexToRgb(t);
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(t);
  return m ? [+m[1], +m[2], +m[3]] : null;
};

/** WCAG relative luminance and contrast ratio. */
const lum = ([r, g, b]: RGB) => {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [parseColor(a), parseColor(b)];
  if (!x || !y) return 0;
  const [l1, l2] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (l1 + 0.05) / (l2 + 0.05);
};
/** A light theme (light page, dark text), e.g. clean-light. */
export const isLightTheme = (t: Theme) => lum(parseColor(t.colors.bg) ?? [0, 0, 0]) > 0.4;

const key = (c: RGB) => c.join(",");
const toHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** Swap colours in a CSS value: every #hex or rgb()/rgba() whose rgb is in `map` takes the new rgb, keeping its form and alpha. */
export const recolor = (css: string, map: Map<string, RGB>): string =>
  css
    .replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (m) => {
      const c = hexToRgb(m);
      const to = c && map.get(key(c));
      return to ? toHex(to) : m;
    })
    .replace(/rgb(a?)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi, (m, a: string, r: string, g: string, b: string) => {
      const to = map.get(`${+r},${+g},${+b}`);
      return to ? `rgb${a}(${to[0]},${to[1]},${to[2]}` : m;
    });

const mapStrings = <T extends Record<string, unknown>>(o: T, f: (s: string) => string): T => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === "string") out[k] = f(v);
    else if (Array.isArray(v)) out[k] = v.map((x) => (typeof x === "string" ? f(x) : x));
    else if (typeof v === "function") out[k] = (...args: unknown[]) => {
      const r = (v as (...a: unknown[]) => unknown)(...args);
      return typeof r === "string" ? f(r) : r;
    };
    else out[k] = v;
  }
  return out as T;
};

/** The theme re-coloured for a lane; the theme itself when no tint is set. */
export const tintTheme = (theme: Theme, tint?: Tint | null): Theme => {
  if (!tint) return theme;
  const p = TINT_PALETTES[tint][isLightTheme(theme) ? "light" : "dark"];
  const map = new Map<string, RGB>();
  const pairs: [string, string][] = [
    [theme.colors.accent, p.accent],
    [theme.colors.highlight, p.highlight],
    [theme.colors.accentDeep, p.accentDeep],
  ];
  // Never re-colour the page or the text, should a theme share one of them with its accents.
  const keep = new Set([theme.colors.bg, theme.colors.text].map((c) => parseColor(c)).filter((c): c is RGB => !!c).map(key));
  for (const [from, to] of pairs) {
    const f = parseColor(from);
    const t = parseColor(to);
    if (f && t && !keep.has(key(f)) && !map.has(key(f))) map.set(key(f), t);
  }
  const f = (s: string) => recolor(s, map);
  return {
    ...theme,
    colors: { ...mapStrings(theme.colors, f), accent: p.accent, highlight: p.highlight, accentDeep: p.accentDeep, onAccent: p.onAccent },
    map: mapStrings(theme.map, f),
    series: theme.series,
    backdrop: mapStrings(theme.backdrop, f),
    effects: mapStrings(theme.effects, f),
  };
};
