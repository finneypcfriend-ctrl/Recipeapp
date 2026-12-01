import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseLanding } from "./land-day.ts";

const beef = { calories: 1152, fatG: 90.7, carbsG: 0, fiberG: 0, netCarbsG: 0, sugarsG: 0, proteinG: 77.9, cost: 4.1 };
const tallow = { calories: 126, fatG: 14, carbsG: 0, fiberG: 0, netCarbsG: 0, sugarsG: 0, proteinG: 0, cost: 0.49 };
const egg = { calories: 70, fatG: 5, carbsG: 0, fiberG: 0, netCarbsG: 0, sugarsG: 0, proteinG: 6, cost: 0.16 };
const empty = { calories: 0, fatG: 0, carbsG: 0, fiberG: 0, netCarbsG: 0, sugarsG: 0, proteinG: 0, cost: 0 };
const eggs = [0, 0.5, 1, 1.5, 2, 2.5, 3];
const fats = Array.from({ length: 33 }, (_, index) => index / 4);

function scale(macros: typeof beef, factor: number) {
  return {
    calories: macros.calories * factor,
    fatG: macros.fatG * factor,
    carbsG: macros.carbsG * factor,
    fiberG: macros.fiberG * factor,
    netCarbsG: macros.netCarbsG * factor,
    sugarsG: macros.sugarsG * factor,
    proteinG: macros.proteinG * factor,
    cost: macros.cost * factor,
  };
}

function add(left: typeof beef, right: typeof beef) {
  return {
    calories: left.calories + right.calories,
    fatG: left.fatG + right.fatG,
    carbsG: left.carbsG + right.carbsG,
    fiberG: left.fiberG + right.fiberG,
    netCarbsG: left.netCarbsG + right.netCarbsG,
    sugarsG: left.sugarsG + right.sugarsG,
    proteinG: left.proteinG + right.proteinG,
    cost: left.cost + right.cost,
  };
}

function meatChoices(): number[] {
  const values: number[] = [];
  for (let value = 0.2; value <= 1.5 + 1e-9; value += 0.05) values.push(Math.round(value * 20) / 20);
  return values;
}

test("0.4 lb plus 2.5 eggs and 4.5 tbsp tallow is replaced by more primary meat and no eggs", () => {
  const targets = { calories: 1800, protein: 90, fat: 150, carbs: 20 };
  const goal = { calories: 1800, fatG: 150, carbsG: 12, fiberG: 4, netCarbsG: 8, sugarsG: 3, proteinG: 90, cost: 0 };
  const bad = add(add(scale(beef, 0.4), scale(tallow, 4.5)), scale(egg, 2.5));
  const base = {
    calories: goal.calories - bad.calories,
    fatG: goal.fatG - bad.fatG,
    carbsG: 8,
    fiberG: 2,
    netCarbsG: 6,
    sugarsG: 1,
    proteinG: goal.proteinG - bad.proteinG,
    cost: 0,
  };
  const pick = chooseLanding({
    targets,
    base,
    meats: meatChoices().map((amount) => ({ amount, macros: scale(beef, amount) })),
    batches: [{ amount: 1, macros: empty }],
    fats,
    fatPer: tallow,
    eggs,
    eggPer: egg,
  });
  assert.equal(pick.eggs, 0, `still used ${pick.eggs} eggs at ${pick.meat} lb and ${pick.fat} tbsp`);
  assert.ok(pick.meat >= 0.55, `primary meat only moved to ${pick.meat} lb`);
  assert.ok(pick.fat < 4.5, `tallow stayed at ${pick.fat} tbsp`);
  assert.ok(pick.inBand, `gap ${(pick.gap * 100).toFixed(1)}%`);
});

test("a day already inside 3% with half an egg moves the primary meat and drops the egg", () => {
  const targets = { calories: 1800, protein: 90, fat: 140, carbs: 20 };
  const shown = { calories: 1800 * 1.02, fatG: 140, carbsG: 8, fiberG: 2, netCarbsG: 6, sugarsG: 1, proteinG: 90 * 0.98, cost: 0 };
  const used = add(add(scale(beef, 0.5), scale(tallow, 4.5)), scale(egg, 0.5));
  const base = {
    calories: shown.calories - used.calories,
    fatG: shown.fatG - used.fatG,
    carbsG: 8,
    fiberG: 2,
    netCarbsG: 6,
    sugarsG: 1,
    proteinG: shown.proteinG - used.proteinG,
    cost: 0,
  };
  const pick = chooseLanding({
    targets,
    base,
    meats: meatChoices().map((amount) => ({ amount, macros: scale(beef, amount) })),
    batches: [{ amount: 1, macros: empty }],
    fats,
    fatPer: tallow,
    eggs,
    eggPer: egg,
  });
  assert.equal(pick.eggs, 0, `kept ${pick.eggs} eggs at ${pick.meat} lb and ${pick.fat} tbsp`);
  assert.ok(pick.meat >= 0.55, `meat stayed at ${pick.meat} lb`);
  assert.ok(pick.fat < 4.5, `tallow stayed at ${pick.fat} tbsp`);
  assert.ok(pick.inBand, `gap ${(pick.gap * 100).toFixed(1)}%`);
});
