import type { Recipe, RecipeFile } from "@/lib/recipes/types";

const STAMP_KEYS = ["batchYield", "yieldNote", "bookNutrition", "book", "toppings", "plates", "preset", "filter_course", "bundleStamp", "asides", "ingredients", "instructions", "title"] as const;

/** Pull new Girl Come Eat plates into a browser copy, and refresh her rows that have no personal notes. */
export function mergeBundledRecipes(storedJson: string, bundledJson: string): string {
  try {
    const stored = JSON.parse(storedJson) as RecipeFile;
    const bundled = JSON.parse(bundledJson) as RecipeFile;
    if (!Array.isArray(stored.recipes) || !Array.isArray(bundled.recipes)) return storedJson;
    const have = new Map(stored.recipes.map((recipe) => [recipe.uid, recipe]));
    let changed = false;
    for (const incoming of bundled.recipes) {
      if (incoming.collection !== "girl_come_eat") continue;
      const current = have.get(incoming.uid);
      if (!current) {
        stored.recipes.push(incoming);
        have.set(incoming.uid, incoming);
        changed = true;
        continue;
      }
      if (current.custom_notes || current.variant) continue;
      if (incoming.bundleStamp && current.bundleStamp !== incoming.bundleStamp) {
        const favorite = current.favorite;
        Object.assign(current, incoming, { favorite });
        changed = true;
        continue;
      }
      for (const key of STAMP_KEYS) {
        const value = incoming[key as keyof Recipe];
        if (value != null && current[key as keyof Recipe] == null) {
          Object.assign(current, { [key]: value });
          changed = true;
        }
      }
    }
    if (!changed) return storedJson;
    if (stored.metadata) stored.metadata.recipe_count = stored.recipes.length;
    return JSON.stringify(stored);
  } catch {
    return storedJson;
  }
}
