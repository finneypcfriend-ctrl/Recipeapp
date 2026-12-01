"""Add Girl, Come Eat recipes (not build-a-plate pages) to public/all_recipes.json."""

import json
import re
import unicodedata
import zipfile
from pathlib import Path

ROOT = Path("/workspace")
ZIP = ROOT / "artifacts/girl-come-eat-recipes.zip"
OUT = ROOT / "public/all_recipes.json"
PHOTO_DIR = ROOT / "public/photos/girl-come-eat"

FRACT = {"½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875}
UNIT = {
    "cup": "cup", "cups": "cup", "c": "cup",
    "tablespoon": "tbsp", "tablespoons": "tbsp", "tbsp": "tbsp", "tbs": "tbsp", "tbsp.": "tbsp",
    "teaspoon": "tsp", "teaspoons": "tsp", "tsp": "tsp", "tsp.": "tsp",
    "ounce": "oz", "ounces": "oz", "oz": "oz", "oz.": "oz",
    "pound": "lb", "pounds": "lb", "lb": "lb", "lbs": "lb", "lb.": "lb",
    "gram": "g", "grams": "g", "g": "g",
    "kilogram": "kg", "kg": "kg",
    "milliliter": "ml", "milliliters": "ml", "ml": "ml",
    "liter": "l", "liters": "l", "l": "l",
    "clove": "clove", "cloves": "clove",
    "slice": "slice", "slices": "slice",
    "drop": "drop", "drops": "drop",
    "pinch": "pinch", "pinches": "pinch",
    "dash": "dash", "dashes": "dash",
    "sprinkle": "sprinkle", "sprinkles": "sprinkle",
    "splash": "splash",
    "can": "can", "cans": "can",
    "jar": "jar", "jars": "jar",
    "stick": "stick", "sticks": "stick",
    "package": "package", "packages": "package", "pkg": "package",
    "head": "head", "heads": "head",
    "bunch": "bunch", "bunches": "bunch",
    "strip": "strip", "strips": "strip",
    "piece": "piece", "pieces": "piece",
    "serving": "serving", "servings": "serving",
    "batch": "batch",
    "egg": "egg", "eggs": "egg",
}
LOOSE = {
    "salt", "pepper", "eggs", "egg", "ice", "water", "butter", "ghee", "bacon", "mustard",
    "parmesan", "paprika", "oregano", "cumin", "garlic", "onion",
}
TOOL = re.compile(
    r"\b(saucepans?|skillets?|ovens?|whisks?|blenders?|food processors?|parchment|aluminum foil|thermometers?|"
    r"spatulas?|tongs|mixing bowls?|baking sheets?|silicone molds?|molds?|ramekins?|muffin tins?|baking dishes?|roasting pans?|"
    r"strainers?|cheesecloth|trivets?|instant pots?|waffle makers?|waffle irons?|piping bags?|zip-top|scissors|"
    r"rolling pins?|double boilers?|mason jars?|immersion blenders?|hand mixers?|stand mixers?|slotted spoons?|"
    r"dessert cups?|spoon or dropper|forks? for cutting|pots? and strainers?|measuring cups?)\b",
    re.I,
)
JUNK = re.compile(
    r"(nutrition|approximate per|why this|optional flavors|creamy base ideas|let'?s c|prep ahead|"
    r"build it|ways to enjoy|^storage|one ingredient|almost no prep|brings tacos|works with almost|"
    r"crispy, cheesy|endlessly customizable|high-protein coating|no breadcrumbs|coarse and fine|"
    r"batch-and-freezer|measure with your heart|season with your heart|my favorite is|"
    r"\$|cheese:\s*~)",
    re.I,
)
SENTENCE = re.compile(r"\b(until|according|together in|add it to|set aside|heated through)\b", re.I)


def clean(text: str) -> str:
    kept = []
    for char in text:
        if char in "❤️💛💗🖤🤍":
            continue
        category = unicodedata.category(char)
        if category.startswith("So") or category == "Sk":
            continue
        kept.append(char)
    return re.sub(r"\s+", " ", "".join(kept)).strip(" \t-•")


def number_token(token: str):
    token = token.strip()
    if token in FRACT:
        return FRACT[token]
    mixed = re.fullmatch(r"(\d+)\s*([½⅓⅔¼¾⅛⅜⅝⅞])", token)
    if mixed:
        return int(mixed.group(1)) + FRACT[mixed.group(2)]
    mixed2 = re.fullmatch(r"(\d+)\s+(\d+)\s*/\s*(\d+)", token)
    if mixed2:
        return int(mixed2.group(1)) + int(mixed2.group(2)) / int(mixed2.group(3))
    frac = re.fullmatch(r"(\d+)\s*/\s*(\d+)", token)
    if frac:
        return int(frac.group(1)) / int(frac.group(2))
    if re.fullmatch(r"\d+(?:\.\d+)?", token):
        return float(token)
    words = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "half": 0.5}
    return words.get(token.lower())


def parse_line(raw: str):
    text = clean(raw)
    if not text or JUNK.search(text) or SENTENCE.search(text):
        return None
    if len(text) > 160:
        return None
    body = text.replace("–", "-").replace("—", "-")
    qty = None
    qty_max = None
    unit = None
    item = body
    lead = re.match(
        r"^((?:a|an|one|two|three|four|half)(?=\s)|\d+\s*/\s*\d+|\d+\s+\d+\s*/\s*\d+|\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅛⅜⅝⅞])?|[½⅓⅔¼¾⅛⅜⅝⅞])"
        r"(?:\s*-\s*(\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅛⅜⅝⅞])?|[½⅓⅔¼¾⅛⅜⅝⅞]))?\s*(.*)$",
        body,
        re.I,
    )
    if lead and number_token(lead.group(1).replace(" ", "")) is not None:
        qty = number_token(lead.group(1).replace(" ", ""))
        if lead.group(2):
            qty_max = number_token(lead.group(2).replace(" ", ""))
        rest = (lead.group(3) or "").strip()
        unit_match = re.match(r"^([A-Za-z][A-Za-z.]*)\b\s*(.*)$", rest)
        if unit_match and unit_match.group(1).lower().rstrip(".") in UNIT:
            unit = UNIT[unit_match.group(1).lower().rstrip(".")]
            item = unit_match.group(2).strip()
        else:
            item = rest
    else:
        loose = re.match(r"^(pinch|pinches|dash|dashes|splash|sprinkle|sprinkles)\s+(?:of\s+)?(.+)$", body, re.I)
        if loose:
            unit = UNIT[loose.group(1).lower()]
            qty = 1
            item = loose.group(2).strip()
        else:
            item = body
    item = re.sub(r"^of\s+", "", item, flags=re.I).strip(" ,")
    item = re.sub(r",?\s*(optional|to taste|if needed|if desired|for the (skillet|pan|oven|pot).*|measure with your heart.*)$", "", item, flags=re.I).strip(" ,")
    item = re.sub(r",?\s+for$", "", item, flags=re.I).strip()
    if unit == "egg" and item.lower() in {"", "separated", "beaten", "lightly beaten"}:
        item = "eggs"
    if unit is None and re.match(r"^(?:large |medium |small |hard-boiled |hard boiled )?eggs?$", item, re.I):
        unit = "egg"
        item = "eggs"
    if not item or JUNK.search(item) or TOOL.search(item) or TOOL.search(text) and qty is None:
        return None
    if re.search(r"\b(dish|pan|pot|bowl|sheet|whisk|oven|processor|blender|mold|tin|thermometer|strainer)\b", item, re.I):
        return None
    item = re.split(r"\b(?:is my favorite|but cheddar|but most)\b", item, maxsplit=1, flags=re.I)[0].strip(" ,")
    words = [word.strip(".,") for word in item.lower().split()]
    if qty is None and (len(words) == 1 and words[0] not in LOOSE or words[0] in {"french", "toast", "cheese", "yogurt", "mayo", "homemade"}):
        return None
    if re.match(r"^(if |after |once |while |makes |prep |carbs:|approximate)", item, re.I):
        return None
    if qty is None and item.lower() in {"butter mayo", "bacon mayo", "blended cottage", "plain greek", "cottage cheese", "sour cream", "parmesan topping", "chips for topping"}:
        return None
    if qty is None and ", or " in item.lower():
        return None
    entry = {"raw": text, "item": item}
    if qty is not None:
        entry["quantity"] = round(qty, 4)
        entry["quantity_value"] = round(qty, 4)
    if qty_max is not None:
        entry["quantity_max"] = round(qty_max, 4)
    if unit:
        entry["unit"] = unit
    return entry


def merge_lines(lines: list[str]) -> list[str]:
    merged: list[str] = []
    for line in lines:
        text = clean(line)
        if not text:
            continue
        if merged and re.search(r"(,|or|grated|shredded)$", merged[-1], re.I) and len(text.split()) <= 4:
            merged[-1] = f"{merged[-1]} {text}"
        else:
            merged.append(text)
    return merged


def main():
    with zipfile.ZipFile(ZIP) as archive:
        data = json.loads(archive.read("recipes.json"))
        recipes = [recipe for recipe in data["recipes"] if recipe.get("category") != "Plate"]
        titles = sorted((recipe["title"] for recipe in recipes), key=len, reverse=True)
        PHOTO_DIR.mkdir(parents=True, exist_ok=True)
        built = []
        skipped_plates = [recipe["title"] for recipe in data["recipes"] if recipe.get("category") == "Plate"]
        for recipe in recipes:
            ingredients = []
            for text in merge_lines([line.get("text") or "" for line in recipe.get("ingredients") or []]):
                parsed = parse_line(text)
                if not parsed:
                    continue
                batch = re.match(r"^(?:full )?batch\s+(.+)$", parsed["item"], re.I)
                if batch:
                    name = batch.group(1).strip()
                    hit = next((title for title in titles if title.lower() == name.lower() or title.lower().startswith(name.lower() + " ") or title.lower().startswith(name.lower())), None)
                    if hit:
                        parsed = {"raw": f"1 recipe {hit}", "item": hit, "quantity": 1, "quantity_value": 1, "unit": "recipe"}
                ingredients.append(parsed)
            steps = [clean(step) for step in (recipe.get("instructions") or []) if clean(step)]
            if not steps and recipe["id"] == "magic-taco-dust":
                steps = [
                    "Stir the chili powder, cumin, paprika, garlic powder, onion powder, salt, oregano, black pepper, and cayenne together until the color is even.",
                    "Store in an airtight jar. Use about 2 to 3 tablespoons per pound of meat.",
                ]
            if not ingredients or not steps:
                skipped_plates.append(f"{recipe['title']} (not a plate, but no usable ingredients or steps)")
                continue
            images = recipe.get("images") or ([recipe["image"]] if recipe.get("image") else [])
            photo_name = ""
            if images:
                photo_name = f"{recipe['id']}.jpg"
                target = PHOTO_DIR / photo_name
                target.write_bytes(archive.read(images[0]))
            notes = clean(recipe.get("notes") or "")
            built.append(
                {
                    "uid": f"girl_come_eat:{recipe['id']}",
                    "id": recipe["id"],
                    "title": recipe["title"],
                    "collection": "girl_come_eat",
                    "collection_name": "Girl Come Eat",
                    "author": "Shelli Murray",
                    "image_url": f"photos/girl-come-eat/{photo_name}" if photo_name else None,
                    "description": clean(recipe.get("description") or "") or None,
                    "ingredients": ingredients,
                    "instructions": steps,
                    "notes": [notes] if notes else None,
                    "servings": clean(recipe.get("servings") or "") or None,
                    "yield": clean(recipe.get("yield") or "") or None,
                    "prep_time": clean(recipe.get("prep_time") or "") or None,
                    "cook_time": clean(recipe.get("cook_time") or "") or None,
                    "total_time": clean(recipe.get("total_time") or "") or None,
                    "categories": ["Girl Come Eat"],
                    "tags": ["Girl Come Eat"],
                    "date_published": "2026-12-01",
                }
            )
        file = json.loads(OUT.read_text())
        existing = [recipe for recipe in file["recipes"] if recipe.get("collection") != "girl_come_eat"]
        file["recipes"] = existing + built
        meta = file.setdefault("metadata", {})
        counts = {}
        for recipe in file["recipes"]:
            key = recipe.get("collection") or "unknown"
            counts[key] = counts.get(key, 0) + 1
        meta["recipe_count"] = len(file["recipes"])
        meta["counts_per_collection"] = counts
        meta["last_updated"] = "2026-12-01"
        OUT.write_text(json.dumps(file, indent=1, ensure_ascii=False) + "\n")
        print(json.dumps({"added": len(built), "plates_skipped": sum(1 for name in skipped_plates if "not a plate" not in name), "other_skipped": [name for name in skipped_plates if "not a plate" in name], "total": len(file["recipes"])}, indent=2))


if __name__ == "__main__":
    main()
