import type { MealTopping } from "@/lib/plans/model";
import type { Aside, Recipe } from "@/lib/recipes/types";

export function toppingStartsOn(preset: boolean, optional?: boolean): boolean {
  return preset && optional !== true;
}

export interface SwapState {
  toppings: MealTopping[];
  swappedOut: string[];
}

/** Toggle one swap. A second swap of the same ingredient turns the first one off. */
export function toggleSwap(state: SwapState, aside: Aside, ingredientNames: readonly string[]): { state: SwapState; toast?: string } {
  const replaces = (aside.replaces?.library || aside.replaces?.item || "").trim();
  const key = replaces.toLowerCase();
  const active = state.toppings.find((topping) => topping.swappedFrom?.toLowerCase() === key && topping.label === aside.item);
  if (active) {
    return {
      state: {
        toppings: state.toppings.filter((topping) => topping !== active),
        swappedOut: state.swappedOut.filter((name) => name.toLowerCase() !== key),
      },
    };
  }
  const toppings = state.toppings.filter((topping) => topping.swappedFrom?.toLowerCase() !== key);
  const swappedOut = state.swappedOut.filter((name) => name.toLowerCase() !== key);
  const found = ingredientNames.some((name) => name.trim().toLowerCase() === key) || state.toppings.some((topping) => (topping.libraryName || topping.label).trim().toLowerCase() === key);
  const next: MealTopping = {
    label: aside.item,
    amount: aside.amount ?? 1,
    unit: aside.unit || "serving",
    libraryName: aside.library || undefined,
    recipeUid: aside.is_recipe || undefined,
    swappedFrom: replaces,
    estimated: aside.estimated,
    reason: aside.reason,
  };
  return {
    state: { toppings: [...toppings, next], swappedOut: [...swappedOut, replaces] },
    toast: found ? undefined : `Couldn't find ${aside.replaces?.item || replaces} to swap: added ${aside.item} instead.`,
  };
}

type SwapLine = string | { item?: string | null; raw?: string | null; sourced_name?: string | null };

function lineName(line: SwapLine): string {
  if (typeof line === "string") return line;
  return line.item || line.raw || line.sourced_name || "";
}

/** Drop lines a swap replaced so grocery and macros do not count both. */
export function recipeWithoutSwaps<T extends {
  ingredients?: Recipe["ingredients"];
  estimated_ingredients?: Recipe["estimated_ingredients"];
  ingredient_sections?: Recipe["ingredient_sections"];
}>(recipe: T, names: readonly string[] | undefined): T {
  if (!names?.length) return recipe;
  const blocked = new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean));
  const keep = (line: SwapLine) => !blocked.has(lineName(line).trim().toLowerCase());
  return {
    ...recipe,
    ingredients: recipe.ingredients?.filter((line) => keep(line)),
    estimated_ingredients: recipe.estimated_ingredients?.filter((line) => keep(line)),
    ingredient_sections: recipe.ingredient_sections?.map((section) => ({
      ...section,
      items: section.items?.filter((line) => keep(line)),
    })),
  };
}
