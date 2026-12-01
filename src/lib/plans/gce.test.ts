import assert from "node:assert/strict";
import { test } from "node:test";
import { recipeWithoutSwaps, toggleSwap, toppingStartsOn } from "./gce.ts";
import { fallbackPortion, roundBatchNeed } from "./portion.ts";

test("a base with no yield counts as one batch", () => {
  const next = fallbackPortion(null);
  assert.equal(next.portion, 1);
  assert.equal(next.portionUnknown, true);
  assert.deepEqual(fallbackPortion(0.25), { portion: 0.25, portionUnknown: false });
});

test("grocery batch shares round up", () => {
  assert.equal(roundBatchNeed(1.2, "piece"), 1.5);
  assert.equal(roundBatchNeed(0.3, "cup"), 0.5);
  assert.equal(roundBatchNeed(0.1, "tbsp"), 0.25);
  assert.equal(roundBatchNeed(2.1, "tbsp"), 2.5);
});

test("optional garnishes start unchecked", () => {
  assert.equal(toppingStartsOn(true, true), false);
  assert.equal(toppingStartsOn(true, false), true);
  assert.equal(toppingStartsOn(false, false), false);
});

test("a swap strikes the old line and restores it", () => {
  const aside = { kind: "swap" as const, item: "Ham", amount: 1, unit: "oz", library: "deli ham (GV black forest)", optional: true as const, source: "Swap the pepperoni", replaces: { item: "Pepperoni", library: "pepperoni" } };
  const first = toggleSwap({ toppings: [], swappedOut: [] }, aside, ["pepperoni"]);
  assert.equal(first.toast, undefined);
  assert.deepEqual(first.state.swappedOut, ["pepperoni"]);
  assert.equal(first.state.toppings[0]?.label, "Ham");
  assert.equal(first.state.toppings[0]?.amount, 1);
  const back = toggleSwap(first.state, aside, ["pepperoni"]);
  assert.deepEqual(back.state.toppings, []);
  assert.deepEqual(back.state.swappedOut, []);
});

test("a swap removes the replaced ingredient from the recipe count", () => {
  const recipe = {
    uid: "plate",
    title: "Plate",
    ingredients: [{ item: "pepperoni", quantity: "10", unit: "slice" }, { item: "cheese", quantity: "1", unit: "oz" }],
  };
  const next = recipeWithoutSwaps(recipe, ["pepperoni"]);
  assert.deepEqual(next.ingredients?.map((line) => (typeof line === "string" ? line : line.item)), ["cheese"]);
});
