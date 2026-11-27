// Geometry of the long-Short chapter layouts (episode.json `layout`: photo, split, quote, document). Pure, so it's
// tested on its own; formats/LongShort.tsx draws from it. All values are pixels in the 1080×1920 frame.

export type Rect = { left: number; top: number; width: number; height: number };

/** Content stays above this line: the captions pill (LONG_CAPTIONS) sits under it, above the Shorts interface. */
export const CONTENT_BOTTOM = 1320;

/** 'photo': the visual's frame, edge to edge under the chapter line, with a text band under it. */
export const PHOTO_BOX: Rect = { left: 0, top: 284, width: 1080, height: 816 };
/** 'photo': the band under the picture that holds the headline, then each stat. */
export const PHOTO_BAND_TOP = PHOTO_BOX.top + PHOTO_BOX.height + 22;

/**
 * A photo fills the box (cropped at the sides or top and bottom) when the crop keeps at least this much of it;
 * a picture much wider or taller than the box (a panorama, a screenshot strip) is shown whole instead.
 */
export const PHOTO_MIN_KEEP = 0.66;

/**
 * How a visual of `aspect` (width / height) sits in the photo box: 'cover' fills the box (aimed with `focus`),
 * 'contain' fits it whole, centred. Graphics (`graphic`) always show whole.
 */
export const photoPlacement = (aspect: number, graphic: boolean, box: Rect = PHOTO_BOX): { fill: "cover" | "contain"; rect: Rect } => {
  const boxAspect = box.width / box.height;
  const keep = aspect > boxAspect ? boxAspect / aspect : aspect / boxAspect;
  if (!graphic && keep >= PHOTO_MIN_KEEP) return { fill: "cover", rect: box };
  const width = Math.min(box.width, box.height * aspect);
  const height = width / aspect;
  return {
    fill: "contain",
    rect: {
      left: Math.round(box.left + (box.width - width) / 2),
      top: Math.round(box.top + (box.height - height) / 2),
      width: Math.round(width),
      height: Math.round(height),
    },
  };
};

/** CSS object-position for a cover crop aimed at `focus` ([x, y] fractions); a little above centre by default (faces). */
export const objectPosition = (focus?: [number, number]) => {
  const [x, y] = focus ?? [0.5, 0.38];
  return `${Math.round(x * 100)}% ${Math.round(y * 100)}%`;
};

/** 'split': the area the two cards share (under the headline band, over the captions). */
export const SPLIT_AREA: Rect = {
  left: 60,
  top: 470,
  width: 960,
  height: CONTENT_BOTTOM - 470,
};
export const SPLIT_GAP = 30;
/** Height kept under each card for its label. */
export const SPLIT_LABEL = 54;

export type SplitSlot = {
  card: Rect;
  label: { left: number; top: number; width: number };
};

/**
 * The two cards of a split chapter, each fitted whole into its half: stacked (one above the other) unless both
 * visuals are taller than wide, then side by side. Each card keeps its own aspect ratio, centred in its half.
 */
export const splitSlots = (aspects: [number, number], area: Rect = SPLIT_AREA): { orientation: "stacked" | "side"; slots: [SplitSlot, SplitSlot] } => {
  const side = aspects[0] < 1 && aspects[1] < 1;
  // Stacked, the first card sits at the bottom of its half and the second at the top of its own, so the pair reads as one block.
  const fit = (aspect: number, cell: Rect, align: "start" | "center" | "end"): SplitSlot => {
    const boxH = cell.height - SPLIT_LABEL;
    const width = Math.min(cell.width, boxH * aspect);
    const height = width / aspect;
    const left = Math.round(cell.left + (cell.width - width) / 2);
    const top = Math.round(cell.top + (align === "start" ? 0 : align === "end" ? boxH - height : (boxH - height) / 2));
    return {
      card: { left, top, width: Math.round(width), height: Math.round(height) },
      label: { left, top: Math.round(top + height + 10), width: Math.max(Math.round(width), 260) },
    };
  };
  if (side) {
    const w = (area.width - SPLIT_GAP) / 2;
    return {
      orientation: "side",
      slots: [fit(aspects[0], { ...area, width: w }, "center"), fit(aspects[1], { ...area, left: area.left + w + SPLIT_GAP, width: w }, "center")],
    };
  }
  const h = (area.height - SPLIT_GAP) / 2;
  return {
    orientation: "stacked",
    slots: [fit(aspects[0], { ...area, height: h }, "end"), fit(aspects[1], { ...area, top: area.top + h + SPLIT_GAP, height: h }, "start")],
  };
};

/** 'quote': the speaker's photo card is fitted into this box; the quote runs from under it to CONTENT_BOTTOM. */
export const QUOTE_PHOTO_BOX = { top: 452, width: 960, height: 470 };

/** A highlight region ([x, y, w, h] fractions) clamped inside the picture, as CSS percentages. */
export const highlightRect = ([x, y, w, h]: [number, number, number, number]) => {
  const cx = Math.min(Math.max(x, 0), 1);
  const cy = Math.min(Math.max(y, 0), 1);
  const cw = Math.max(0, Math.min(w, 1 - cx));
  const ch = Math.max(0, Math.min(h, 1 - cy));
  const pct = (n: number) => `${+(n * 100).toFixed(3)}%`;
  return { left: pct(cx), top: pct(cy), width: pct(cw), height: pct(ch) };
};

/**
 * 'document' with `highlight.zoom`: how far the card's picture zooms toward the highlighted region (so a line of small
 * print reads on a phone) and where the zoomed window sits, as fractions of the picture. `k` runs 0 → 1 over the zoom.
 * The window never leaves the picture, so the card stays filled.
 */
export const docZoom = ([x, y, w, h]: [number, number, number, number], k: number, max = 1.8) => {
  const target = Math.min(max, Math.max(1, 0.86 / Math.max(w, h, 0.01)));
  const scale = 1 + (target - 1) * Math.min(1, Math.max(0, k));
  const span = 1 / scale;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const left = Math.min(Math.max(cx - span / 2, 0), 1 - span);
  const top = Math.min(Math.max(cy - span / 2, 0), 1 - span);
  return { scale, left, top };
};
