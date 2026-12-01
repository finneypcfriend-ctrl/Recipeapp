import { createServer } from "vite";
import { readFileSync } from "node:fs";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const portion = await server.ssrLoadModule("/src/lib/plans/portion.ts");
const mealMod = await server.ssrLoadModule("/src/lib/sourced/meal.ts");
const grocery = await server.ssrLoadModule("/src/lib/plans/grocery.ts");
const file = JSON.parse(readFileSync("public/all_recipes.json", "utf8"));
const catalog = new Map(file.recipes.map((recipe) => [recipe.uid, recipe]));
const mayo = catalog.get("girl_come_eat:butter-mayo");
const alfredo = catalog.get("girl_come_eat:classic-alfredo-sauce");
const plate = file.recipes.find((recipe) => recipe.title === "Olive Garden Dupe");
const problems = [];
const share = portion.shareOfYield(2, "tbsp", 16, "tbsp");
if (Math.abs(share - 2 / 16) > 1e-9) problems.push(`2 tbsp of 16 is ${share}`);
if (portion.shareOfYield(2, "tbsp", null, null) != null) problems.push("measured spoon without a yield was not partial");
const batch = mealMod.mealMacros(mayo, catalog);
const spoon = mealMod.toppingMath({ amount: 2, unit: "tbsp", recipeUid: mayo.uid, label: "Butter Mayo" }, catalog, [{ id: "mayo", recipeUid: mayo.uid, yieldAmount: 16, yieldUnit: "tbsp", scale: 1 }]);
const ratio = batch.macros.calories ? spoon.macros.calories / batch.macros.calories : 0;
if (Math.abs(ratio - 0.125) > 0.02) problems.push(`mayo spoon calories ${spoon.macros.calories} vs batch ${batch.macros.calories}`);
if (spoon.partial) problems.push("mayo spoon marked partial");
const side = mealMod.toppingMath({ amount: 0.25, unit: "cup", recipeUid: alfredo.uid, label: "Alfredo" }, catalog, [{ id: "alf", recipeUid: alfredo.uid, yieldAmount: 1, yieldUnit: "cup", scale: 1 }]);
const alf = mealMod.mealMacros(alfredo, catalog);
const alfRatio = alf.macros.calories ? side.macros.calories / alf.macros.calories : 0;
if (Math.abs(alfRatio - 0.25) > 0.02) problems.push(`alfredo side ${side.macros.calories} vs batch ${alf.macros.calories}`);
if (plate.ingredients?.length) problems.push("plate stored component ingredients");
if (plate.preset?.toppings?.some((item) => item.lines || item.ingredients)) problems.push("topping stored a recipe's lines");
const plan = {
  id: "p",
  start: "2026-12-01",
  end: "2026-12-01",
  days: {
    "2026-12-01": [
      { id: "a", slot: "breakfast", recipeUid: "", title: "One", versionLabel: "", portion: 1, toppings: [{ label: "Butter Mayo", amount: 2, unit: "tbsp", recipeUid: mayo.uid, batchId: "mayo" }] },
      { id: "b", slot: "lunch", recipeUid: "", title: "Two", versionLabel: "", portion: 1, toppings: [{ label: "Butter Mayo", amount: 2, unit: "tbsp", recipeUid: mayo.uid, batchId: "mayo" }] },
    ],
  },
  batches: [{ id: "mayo", recipeUid: mayo.uid, title: "Butter Mayo", servings: 1, yieldAmount: 16, yieldUnit: "tbsp", scale: 1 }],
};
const once = grocery.collectUsage([plan], ["p"], catalog);
const full = grocery.collectUsage([{ ...plan, days: { "2026-12-01": [] } }], ["p"], catalog);
for (const [name, servings] of once) {
  const alone = full.get(name) ?? 0;
  if (Math.abs(servings - alone) > 0.02) problems.push(`grocery double counted ${name}: meals+batch ${servings} vs batch ${alone}`);
}
const meal = { recipeUid: "girl_come_eat:bacon-cheeseburger-soup", title: "Bowl", toppings: plate.preset.toppings, lines: undefined };
if (meal.lines) problems.push("meal chip stored ingredient lines");
console.log(JSON.stringify({ ok: problems.length === 0, problems, mayoCalories: batch.macros.calories, spoonCalories: spoon.macros.calories, ratio, alfRatio, groceryLines: once.size }, null, 2));
await server.close();
if (problems.length) process.exit(1);
