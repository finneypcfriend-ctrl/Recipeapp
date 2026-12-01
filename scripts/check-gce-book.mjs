import { createServer } from "vite";
import { readFileSync } from "node:fs";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const mealMod = await server.ssrLoadModule("/src/lib/sourced/meal.ts");
const portion = await server.ssrLoadModule("/src/lib/plans/portion.ts");
const file = JSON.parse(readFileSync("public/all_recipes.json", "utf8"));
const catalog = new Map(file.recipes.map((recipe) => [recipe.uid, recipe]));

function shareFor(recipe) {
  const compare = recipe.book?.compareAs;
  if (!compare?.unit) return recipe.book?.calories == null ? null : 1;
  const unit = String(compare.unit);
  const amount = Number(compare.amount);
  if (unit === "batch") return amount > 0 ? amount : 1;
  if (unit === "serving") {
    const written = String(recipe.servings ?? recipe.yield ?? "");
    const count = Number.parseFloat(written);
    if (Number.isFinite(count) && count > 0) return amount / count;
  }
  const made = recipe.batchYield;
  const share = portion.shareOfYield(amount, unit, made?.amount, made?.unit);
  return share;
}

const off = [];
const spots = [
  ["girl_come_eat:back-to-basics-breakfast", 951],
  ["girl_come_eat:buttery-cloud-eggs", 674],
  ["girl_come_eat:five-minute-fry-up", 1073],
  ["girl_come_eat:clean-out-the-fridge-bowl", 953],
  ["girl_come_eat:savory-steak-bites", 675],
  ["girl_come_eat:classic-steak-and-eggs", 1136],
  ["girl_come_eat:dreamy-creamy-bacon", 566],
];
for (const recipe of file.recipes) {
  if (recipe.collection !== "girl_come_eat" || !recipe.book) continue;
  const book = recipe.book.calories;
  if (book == null) continue;
  const share = shareFor(recipe);
  if (share == null) continue;
  const math = mealMod.mealMacros(recipe, catalog);
  const app = math.macros.calories * share;
  const gap = book ? (app - book) / book : 0;
  if (Math.abs(gap) > 0.15) off.push(`${recipe.title}: app ${Math.round(app)} book ${book} (${Math.round(gap * 100)}%)`);
}
console.log(`plates over 15%: ${off.length}`);
for (const line of off) console.log(`  ${line}`);
console.log("spot calories");
for (const [uid, expected] of spots) {
  const recipe = catalog.get(uid);
  const math = mealMod.mealMacros(recipe, catalog);
  console.log(`  ${recipe.title}: ${Math.round(math.macros.calories)} expected ${expected} book ${recipe.book?.calories}`);
}
await server.close();
process.exit(0);
