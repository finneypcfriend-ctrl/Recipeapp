/** Convert a measured amount into another unit. Volume stays volume, weight stays weight. */

const ML: Record<string, number> = {
  tsp: 5,
  teaspoon: 5,
  teaspoons: 5,
  tbsp: 15,
  tablespoon: 15,
  tablespoons: 15,
  cup: 240,
  cups: 240,
  ml: 1,
  "fl oz": 30,
  floz: 30,
};

const GRAMS: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  oz: 28.35,
  ounce: 28.35,
  ounces: 28.35,
  lb: 453.6,
  lbs: 453.6,
  pound: 453.6,
  pounds: 453.6,
};

export function canonUnit(unit: string | null | undefined): string {
  return (unit ?? "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/s$/, (end, offset, text) => (text === "lbs" || text === "tbsp" || text === "tsp" ? "" : end))
    .trim();
}

export function convertAmount(amount: number, from: string, to: string): number | null {
  if (!(amount > 0)) return null;
  const source = canonUnit(from);
  const target = canonUnit(to);
  if (!source || !target) return null;
  if (source === target) return amount;
  if (source === "batch" || target === "batch" || source === "recipe" || target === "recipe") return null;
  const fromMl = ML[source];
  const toMl = ML[target];
  if (fromMl && toMl) return (amount * fromMl) / toMl;
  const fromG = GRAMS[source];
  const toG = GRAMS[target];
  if (fromG && toG) return (amount * fromG) / toG;
  return null;
}

/** Fraction of a recipe a measured line uses. Null when the units cannot meet the yield. */
export function shareOfYield(amount: number, unit: string, yieldAmount: number | null | undefined, yieldUnit: string | null | undefined): number | null {
  if (!(amount > 0)) return null;
  const kind = canonUnit(unit);
  if (kind === "batch" || kind === "recipe") return amount;
  if (!(yieldAmount && yieldAmount > 0) || !yieldUnit) {
    if (kind === "batch" || kind === "recipe" || !kind) return amount;
    return null;
  }
  const made = canonUnit(yieldUnit);
  if (kind === "serving" && (made === "serving" || made === "piece" || made === "waffle" || made === "bun")) return amount / yieldAmount;
  const converted = convertAmount(amount, kind, made);
  if (converted == null) return null;
  return converted / yieldAmount;
}
