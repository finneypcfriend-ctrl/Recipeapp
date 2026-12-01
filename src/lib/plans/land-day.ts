import type { GoalTargets } from "./model";

interface Macros {
  calories: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  netCarbsG: number;
  sugarsG: number;
  proteinG: number;
  cost: number;
}

function addMacros(left: Macros, right: Macros): Macros {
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

function scaleMacros(macros: Macros, factor: number): Macros {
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

export interface LandingPick {
  meat: number;
  batch: number;
  fat: number;
  eggs: number;
  gap: number;
  inBand: boolean;
}

interface Piece {
  amount: number;
  macros: Macros;
}

/** Pick batch servings, primary-meat amount, then fat, then eggs. Eggs are only used when no zero-egg option lands inside 3%. */
export function chooseLanding(input: {
  targets: GoalTargets;
  base: Macros;
  meats: Piece[];
  batches: Piece[];
  fats: number[];
  fatPer: Macros | null;
  eggs: number[];
  eggPer: Macros | null;
}): LandingPick {
  const meats = input.meats.length ? input.meats : [{ amount: 0, macros: input.base }];
  const batches = input.batches.length ? input.batches : [{ amount: 0, macros: input.base }];
  const usingBaseSeparately = input.meats.length > 0;
  let best: LandingPick = { meat: meats[0].amount, batch: batches[0].amount, fat: 0, eggs: 0, gap: Infinity, inBand: false };
  const score = (meat: Piece, batch: Piece, fat: number, eggs: number) => {
    let macros = usingBaseSeparately ? addMacros(input.base, meat.macros) : meat.macros;
    if (input.batches.length) macros = addMacros(macros, batch.macros);
    if (input.fatPer && fat > 0) macros = addMacros(macros, scaleMacros(input.fatPer, fat));
    if (input.eggPer && eggs > 0) macros = addMacros(macros, scaleMacros(input.eggPer, eggs));
    if (eggs > 0 && input.targets.protein && macros.proteinG > input.targets.protein * 1.03) return;
    const gap = worstGap(macros, input.targets);
    const pick: LandingPick = { meat: meat.amount, batch: batch.amount, fat, eggs, gap, inBand: gap <= 0.03 };
    if (better(pick, best)) best = pick;
  };
  const scan = (eggs: number[]) => {
    for (const meat of meats) {
      for (const batch of batches) {
        for (const fat of input.fats) {
          for (const egg of eggs) score(meat, batch, fat, egg);
        }
      }
    }
  };
  scan([0]);
  if (!best.inBand && input.eggPer) scan(input.eggs.filter((egg) => egg > 0));
  return best;
}

function better(next: LandingPick, best: LandingPick): boolean {
  if (next.inBand !== best.inBand) return next.inBand;
  if (!next.inBand) {
    if (Math.abs(next.gap - best.gap) > 0.001) return next.gap < best.gap;
    return next.meat > best.meat + 0.001;
  }
  if (next.eggs !== best.eggs) return next.eggs < best.eggs;
  if (Math.abs(next.fat - best.fat) > 0.001) return next.fat < best.fat;
  if (Math.abs(next.meat - best.meat) > 0.001) return next.meat > best.meat;
  return next.gap + 1e-9 < best.gap;
}

function worstGap(macros: Macros, targets: GoalTargets): number {
  const gaps: number[] = [];
  if (targets.calories) gaps.push(Math.abs(macros.calories - targets.calories) / targets.calories);
  if (targets.protein) gaps.push(Math.abs(macros.proteinG - targets.protein) / targets.protein);
  if (targets.fat) gaps.push(Math.abs(macros.fatG - targets.fat) / targets.fat);
  if (targets.carbs && macros.netCarbsG > targets.carbs) gaps.push((macros.netCarbsG - targets.carbs) / targets.carbs);
  return gaps.length ? Math.max(...gaps) : 0;
}
