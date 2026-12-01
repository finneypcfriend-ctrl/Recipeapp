# Girl Come Eat: version-14.1 (f388812) review and fix pack (2026-12-01 CT)

This is a read-only review: nothing was pushed. The pack holds 7 data files, ready to apply with the script described in GROK_BUILD_PROMPT.md §A, plus the code prompt.

## Gap verdicts (Grok Build's 8)
1. **Tailor ignores toppings and no-base plates: CONFIRMED.**
   - `fitInto`/`honeInto` (src/components/recipes/app.tsx:470/540) use `dayRecipe` + `fitScaleOf` on the base only.
   - A no-base plate has recipeUid "", so fit skips it and hone says "has no meals".
   - Fit also overwrites portion on plates.
2. **40 recipes have no batchYield: CONFIRMED** (40/69). It also breaks 11 plate bases via portion=0 (see extra A) and 7 recipe toppings. Seven yield fields hold emoji or marketing text.
3. **17 no-base plates: CONFIRMED** (exact list). 03 turns them into one-plate recipes that use themselves as the base.
4. **Unlinked toppings: CONFIRMED, and more than listed.**
   - Electrolytes, dill/parsley, Everything Bagel (×2), summer sausage, raspberries, smoked paprika, deli turkey, deli ham.
   - Chicken Salad Café's "Easy Chicken & Egg Salad" was split in two and linked to eggs.
5. **Wrong-food links: CONFIRMED, and more than listed.**
   - Yolks were counted as whole eggs or dropped.
   - "Shredded cheese" was linked to the cheddar block.
   - NY strip and "steak seasoning" were linked to **chuck steak**, which isn't a library row at all, so every steak plate silently had no steak macros.
   - Kielbasa was linked to a ground-pork row.
   - Homemade Ranch was linked to the library ranch row (which returns null).
   - Nachos had "Magic Taco Dust 4 oz" when it should be 4 oz beef.
6. **Grocery half-batches: CONFIRMED.** grocery.ts counts base × portion per meal with no batch rounding.
7. **Book numbers unused: CONFIRMED.** Display-only string. Cheesy Pizza Chips has cost only, and the Backyard string was broken. 06 parses all 121.
8. **Small UX gaps: CONFIRMED.**
   - All rows start checked (`on: preset`).
   - Chip labels repeat the amount.
   - "Add to plan" only works when the recipe was opened from a day.
   - The cook page splits the base from its batches.

## Extra problems found
- A. **portion=0 silent drop:** when `shareOfYield` returns null, draftForRecipe writes portion 0, and grocery/cook then skip the base entirely.
- B. **"1 serving" toppings:** the converter reads bacon "1 serving" as 1 slice, pepperoni as one 2 g slice (10 cal), and ghee/ranch as null. String cheese "2 piece" came out as 7.1 servings (571 cal).
- C. **Leaked lines:** Blue Cheese Dressing and Chocolate Fat Bombs each contain 3 Butter Burger Bowl lines (6 oz beef, Parmesan, 2 tbsp butter).
- D. **Queen's Gravy:** "roast drippings" is linked to the Savory Roast *recipe*, so gravy pulls in roast meat.
- E. **Steakhouse Tacos** lost its meat line, and its instructions are truncated.
- F. **"Butter-Based Ribeye"** should be "Butter-Basted Ribeye" (book p.155).
- G. **Dreamy Ranch:** the book lists only ½ cup sour cream but claims 1 cup at 30 cal/tbsp. The book itself is missing an ingredient.
- H. **Loaded Beef Omelet:** the book page duplicates Clean Out the Fridge's list.

## Files
- 01_yields.json: 40 yields + 8 string cleanups
- 02_ingredient_fixes.json: 72 line ops
- 03_pantry_plates.json: 18 plates
- 04_plate_topping_fixes.json: 20 plates
- 05_library_additions.json: 18 Walmart/USDA rows + 10 remaps
- 06_book_nutrition.json: 121 entries
- 07_asides.json: 955 asides (586 toppings, 133 sides, 73 swaps, 163 "use it on")
- work/: the scripts that generated all of the above, plus asides_review.txt (a human-readable dump)
