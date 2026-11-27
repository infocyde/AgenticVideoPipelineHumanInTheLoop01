import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTENT_BOTTOM, docZoom, highlightRect, objectPosition, PHOTO_BOX, photoPlacement, SPLIT_AREA, splitSlots } from "./longLayout.ts";
import { longLayoutOf } from "./resolve.ts";

const inside = (r: { left: number; top: number; width: number; height: number }, box: { left: number; top: number; width: number; height: number }) =>
  r.left >= box.left - 1 && r.top >= box.top - 1 && r.left + r.width <= box.left + box.width + 1 && r.top + r.height <= box.top + box.height + 1;

test("photo layout: a 16:9 or 3:2 photo fills the box, a panorama, a tall strip and any graphic show whole", () => {
  assert.equal(photoPlacement(16 / 9, false).fill, "cover");
  assert.equal(photoPlacement(3 / 2, false).fill, "cover");
  assert.equal(photoPlacement(1, false).fill, "cover");
  for (const aspect of [3.5, 0.5]) {
    const p = photoPlacement(aspect, false);
    assert.equal(p.fill, "contain", `aspect ${aspect}`);
    assert.ok(inside(p.rect, PHOTO_BOX));
    assert.ok(Math.abs(p.rect.width / p.rect.height - aspect) < 0.02);
  }
  const g = photoPlacement(1200 / 850, true);
  assert.equal(g.fill, "contain");
  assert.ok(inside(g.rect, PHOTO_BOX));
  assert.ok(PHOTO_BOX.top + PHOTO_BOX.height < CONTENT_BOTTOM - 150, "room for the band under the photo");
});

test("objectPosition aims the crop, a little above centre by default", () => {
  assert.equal(objectPosition(), "50% 38%");
  assert.equal(objectPosition([0.62, 0.3]), "62% 30%");
});

test("split layout: two landscape cards stack, two portraits sit side by side, all whole inside the area", () => {
  const stacked = splitSlots([16 / 9, 4 / 3]);
  assert.equal(stacked.orientation, "stacked");
  const side = splitSlots([3 / 4, 2 / 3]);
  assert.equal(side.orientation, "side");
  assert.equal(splitSlots([16 / 9, 3 / 4]).orientation, "stacked");
  for (const { slots } of [stacked, side, splitSlots([1, 1]), splitSlots([3, 0.4])]) {
    const [a, b] = slots;
    for (const s of slots) {
      assert.ok(inside(s.card, SPLIT_AREA), JSON.stringify(s.card));
      assert.ok(s.label.top + 40 <= SPLIT_AREA.top + SPLIT_AREA.height + 1, "label above the captions");
    }
    // The cards never overlap.
    const apart = a.card.left + a.card.width <= b.card.left || a.card.top + a.card.height <= b.card.top;
    assert.ok(apart);
  }
  // Each card keeps its aspect ratio.
  assert.ok(Math.abs(stacked.slots[0].card.width / stacked.slots[0].card.height - 16 / 9) < 0.02);
});

test("highlightRect clamps the region inside the picture", () => {
  assert.deepEqual(highlightRect([0.25, 0.1, 0.5, 0.05]), { left: "25%", top: "10%", width: "50%", height: "5%" });
  assert.deepEqual(highlightRect([0.8, 0.9, 0.5, 0.5]), { left: "80%", top: "90%", width: "20%", height: "10%" });
});

test("docZoom: no zoom at 0, a zoom toward the region at 1 that never leaves the picture", () => {
  assert.deepEqual(docZoom([0.3, 0.1, 0.5, 0.07], 0), { scale: 1, left: 0, top: 0 });
  for (const box of [[0.3, 0.1, 0.5, 0.07], [0, 0, 0.2, 0.1], [0.85, 0.9, 0.15, 0.1], [0.1, 0.1, 0.9, 0.9]] as [number, number, number, number][]) {
    for (const k of [0.3, 0.7, 1]) {
      const z = docZoom(box, k);
      const span = 1 / z.scale;
      assert.ok(z.scale >= 1 && z.scale <= 1.8, `scale ${z.scale}`);
      assert.ok(z.left >= 0 && z.top >= 0 && z.left + span <= 1 + 1e-9 && z.top + span <= 1 + 1e-9, JSON.stringify({ box, k, z }));
    }
  }
  // A small region gets the full zoom and stays in view.
  const z = docZoom([0.4, 0.4, 0.2, 0.05], 1);
  assert.equal(z.scale, 1.8);
  assert.ok(z.left <= 0.4 && z.left + 1 / z.scale >= 0.6);
  // A region as wide as the page doesn't zoom.
  assert.equal(docZoom([0, 0.2, 1, 0.1], 1).scale, 1);
});

test("longLayoutOf: frontier's text-section values and no layout are the card", () => {
  assert.equal(longLayoutOf({}), "card");
  assert.equal(longLayoutOf({ layout: "window" }), "card");
  assert.equal(longLayoutOf({ layout: "full" }), "card");
  for (const l of ["photo", "split", "quote", "document", "card"] as const) assert.equal(longLayoutOf({ layout: l }), l);
});
