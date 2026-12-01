"""Turn Girl Come Eat plates into presets and set batch yields. Does not copy component ingredients onto a plate."""

import json
import re
import unicodedata
import zipfile
from pathlib import Path

ROOT = Path("/workspace")
ZIP = ROOT / "artifacts/girl-come-eat-recipes.zip"
OUT = ROOT / "public/all_recipes.json"
PHOTO_DIR = ROOT / "public/photos/girl-come-eat"
STAMP = "2026-12-01-plates"

FRACT = {"½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875}
WORDS = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "half": 0.5}

SAUCE_TITLES = {
    "butter mayo",
    "butter me up syrup",
    "classic alfredo sauce",
    "queen's gravy",
    "turkey gravy",
    "blue cheese dressing",
    "dreamy ranch dressing",
    "pizza butter",
    "hollandaise",
    "cheddar cheese sauce",
    "queen's white sauce",
    "garlic butter base",
    "smoked paprika ghee bombs",
    "savory butter bombs",
}

YIELDS = {
    "butter-mayo": ({"amount": 16, "unit": "tbsp"}, "Book notes say about 20 tablespoons. This batch is 16 tbsp, so 2 tbsp is 2/16 of the pot."),
    "classic-alfredo-sauce": ({"amount": 1, "unit": "cup"}, "Book lists 4 servings. This batch is 1 cup, so a side is a fraction of the pot."),
    "golden-grid-waffles": ({"amount": 4, "unit": "waffle"}, "Book is 2 large waffles or 4 small. This batch is 4 small waffles."),
    "carnivore-buns": ({"amount": 4, "unit": "bun"}, None),
    "ghee": ({"amount": 32, "unit": "tbsp"}, "Book says about 2 cups (32 tablespoons)."),
    "hollandaise": ({"amount": 0.5, "unit": "cup"}, None),
    "queen's gravy": ({"amount": 1.5, "unit": "cup"}, None),
    "turkey-gravy": ({"amount": 1.5, "unit": "cup"}, None),
    "garlic-butter-base": ({"amount": 0.5, "unit": "cup"}, None),
    "queen's ice cream": ({"amount": 1.5, "unit": "cup"}, None),
    "cheddar-cheese-sauce": ({"amount": 1, "unit": "cup"}, "Book says 4 servings of about 1/4 cup."),
    "carnivore-croutons": ({"amount": 4, "unit": "serving"}, None),
    "carnivore-holiday-stuffing": ({"amount": 4, "unit": "serving"}, None),
    "bacon-garlic-green-beans": ({"amount": 2, "unit": "serving"}, None),
    "bacon-cheeseburger-soup": ({"amount": 3, "unit": "serving"}, None),
    "chicken-pasta": ({"amount": 4, "unit": "serving"}, None),
    "chicken-bacon-alfredo-soup": ({"amount": 2, "unit": "serving"}, None),
    "mac-and-cheese": ({"amount": 4, "unit": "serving"}, None),
    "deviled-eggs": ({"amount": 8, "unit": "piece"}, "Book says 8 deviled eggs (2 servings)."),
    "jammy-eggs": ({"amount": 6, "unit": "piece"}, None),
    "egg-white-crispy-chips": ({"amount": 12, "unit": "piece"}, None),
    "egg-white-wrap": ({"amount": 1, "unit": "piece"}, None),
    "cheesy-cheese-fingers": ({"amount": 6, "unit": "piece"}, None),
    "cheesecake-bites": ({"amount": 6, "unit": "piece"}, None),
    "no-bake-mini-cheesecakes": ({"amount": 2, "unit": "piece"}, None),
    "naomi-s-canned-chicken-chaffles": ({"amount": 4, "unit": "chaffle"}, None),
    "pizza-chaffles": ({"amount": 4, "unit": "chaffle"}, "Book says 4-5 mini or 3 large. This batch is 4 mini chaffles."),
    "toasty-parmesan-clouds": ({"amount": 12, "unit": "piece"}, None),
    "bacon-and-smoked-gouda-egg-bites": ({"amount": 12, "unit": "piece"}, "Book says about 12 egg bites, 4 hearty servings."),
}

LIBRARY = [
    (r"everything bagel|everything but the bagel", None),
    (r"better than bouillon", None),
    (r"pepperoni", "pepperoni"),
    (r"thick-cut bacon|\bbacon\b", "bacon"),
    (r"egg yolk|\beggs?\b", "eggs (large)"),
    (r"\bghee\b", "ghee"),
    (r"\bbutter\b", "butter"),
    (r"parmesan", "parmesan"),
    (r"mozzarella", "mozzarella"),
    (r"havarti", "havarti"),
    (r"cheddar", "cheddar"),
    (r"cottage cheese", "cottage cheese (Daisy 4%)"),
    (r"sour cream", "sour cream"),
    (r"blue cheese", "blue cheese"),
    (r"string cheese", "string cheese"),
    (r"shredded cheese", "cheddar"),
    (r"ground beef|\bbeef burger\b|\bburger\b", "ground beef 80/20"),
    (r"\bribeye\b", "ribeye"),
    (r"\bsalmon\b", "salmon"),
    (r"bone broth|chicken broth|\bbroth\b", "beef bone broth"),
    (r"chuck steak|new york strip|steak bites|\bsteak\b", "chuck steak"),
    (r"\bsalt\b", "salt"),
    (r"garlic powder", "garlic powder"),
    (r"kielbasa", "kielbasa (plain ground pork)"),
    (r"hot dog", "hot dogs (beef franks)"),
    (r"dill pickle|pickle", "pickles (dill chips)"),
    (r"\bmustard\b", "mustard"),
    (r"\branch\b", "ranch dressing"),
    (r"boursin|cream cheese", "cream cheese"),
    (r"heavy cream", "heavy cream"),
    (r"greek yogurt|yogurt", "greek yogurt whole milk"),
]


def clean(text: str) -> str:
    kept = []
    for char in text or "":
        if char in "❤️💛💗🖤🤍":
            continue
        category = unicodedata.category(char)
        if category.startswith("So") or category == "Sk":
            continue
        kept.append(char)
    return re.sub(r"\s+", " ", "".join(kept)).strip(" \t-•*")


def norm(text: str) -> str:
    text = clean(text).lower().replace("&", " and ").replace("'", "")
    return re.sub(r"[^a-z0-9\s]", " ", text)


def tokens(text: str) -> list[str]:
    stop = {"a", "an", "the", "of", "and", "with", "or", "made", "for", "to", "your", "favorite"}
    return [token for token in re.sub(r"\s+", " ", norm(text)).split() if token and token not in stop]


def number_token(token: str):
    token = token.strip().lower()
    if token in FRACT:
        return FRACT[token]
    if token in WORDS:
        return WORDS[token]
    mixed = re.fullmatch(r"(\d+)\s*([½⅓⅔¼¾⅛⅜⅝⅞])", token)
    if mixed:
        return int(mixed.group(1)) + FRACT[mixed.group(2)]
    frac = re.fullmatch(r"(\d+)\s*/\s*(\d+)", token)
    if frac and int(frac.group(2)):
        return int(frac.group(1)) / int(frac.group(2))
    if re.fullmatch(r"\d+(?:\.\d+)?", token):
        return float(token)
    return None


def join_lines(lines: list[str]) -> list[str]:
    joined: list[str] = []
    for line in lines:
        text = clean(line)
        if not text:
            continue
        if re.search(r"^(if |why |add extra|try |keto:|sprinkle with|once you|i almost)", text, re.I):
            continue
        if joined:
            prev = joined[-1]
            broken = bool(
                re.search(r"(\bof|\band|&|\()\s*$", prev, re.I)
                or re.search(r"\b(cheeseburger|me up|taco|gouda|green|bagel|strip|canned|garlic|holiday|grid)$", prev, re.I)
                or re.search(r"\bcanned\s+chicken$", prev, re.I)
            )
            continuation = bool(re.match(r"^(egg bites|chaffles|green beans|syrup|sauce|dressing|buns|waffles)\b", text, re.I))
            if broken and (continuation or (len(text.split()) <= 4 and not re.search(r"\d", text))):
                joined[-1] = f"{prev} {text}"
                continue
        joined.append(text)
    return joined


def drop_bleed(lines: list[str]) -> list[str]:
    if len(lines) <= 3:
        return lines
    head = " ".join(norm(line) for line in lines[:3])
    if "ground beef" in head and "parmesan" in head and "butter" in head:
        return lines[3:]
    return lines


def match_recipe(text: str, recipes: list[dict]) -> dict | None:
    hay = f" {norm(text)} "
    hay_tokens = set(tokens(text))
    best = None
    best_len = 0
    for recipe in recipes:
        title = norm(recipe["title"])
        if len(title) < 4:
            continue
        if f" {title} " in hay or hay.strip() == title:
            if len(title) > best_len:
                best = recipe
                best_len = len(title)
            continue
        title_tokens = tokens(recipe["title"])
        folded = {token.rstrip("s") for token in hay_tokens}
        if len(title_tokens) >= 2 and all(token.rstrip("s") in folded for token in title_tokens) and len(title) > best_len:
            best = recipe
            best_len = len(title)
    if best and best_len >= 8:
        return best
    aliases = [
        (r"smoked gouda", "bacon-and-smoked-gouda-egg-bites"),
        (r"naomi", "naomi-s-canned-chicken-chaffles"),
        (r"bacon garlic", "bacon-garlic-green-beans"),
        (r"\broast\b", "savory-roast"),
        (r"chicken tender", "chicken-fries"),
        (r"mac (?:and|&) cheese", "mac-and-cheese"),
    ]
    by_id = {recipe.get("id"): recipe for recipe in recipes}
    for pattern, recipe_id in aliases:
        if re.search(pattern, text, re.I) and by_id.get(recipe_id):
            return by_id[recipe_id]
    return None


def library_name(text: str) -> str | None:
    for pattern, name in LIBRARY:
        if re.search(pattern, text, re.I):
            return name
    return None


def parse_amount(text: str) -> tuple[float, str]:
    body = clean(text)
    batch = re.search(r"(\d+\s*/\s*\d+|[½⅓⅔¼¾⅛⅜⅝⅞]|\d+(?:\.\d+)?)\s*batch", body, re.I)
    if batch:
        return number_token(batch.group(1).replace(" ", "")) or 1, "batch"
    serving = re.search(r"(\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|[½⅓⅔¼¾⅛]|\d+(?:\.\d+)?)\s*servings?", body, re.I)
    if serving and re.search(r"^\s*(?:about\s+)?(\d+|one|two|three|four|five|six|seven|eight)\b", body, re.I) and re.search(r"\([^)]*serving", body, re.I):
        serving = None
    ounce = re.search(r"(?:about\s+)?(\d+(?:\s*-\s*\d+)?(?:\.\d+)?)\s*-?\s*(?:ounces?|oz)\b", body, re.I)
    spoon = re.search(
        r"(\d+\s*/\s*\d+|[½⅓⅔¼¾⅛]|\d+(?:\.\d+)?(?:\s*[½⅓⅔¼¾⅛])?|one|two|three|four|five|six|seven|eight)\s+(tablespoons?|teaspoons?|tbsp|tsp|cups?)",
        body,
        re.I,
    )
    count = re.search(
        r"^(?:about\s+)?(\d+\s*/\s*\d+|[½⅓⅔¼¾⅛]|\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|a|an)\b",
        body,
        re.I,
    )
    if serving and "batch" not in body.lower():
        return number_token(serving.group(1).split("-")[0].strip()) or 1, "serving"
    if ounce:
        return number_token(ounce.group(1).split("-")[0].strip()) or 1, "oz"
    if spoon:
        unit = spoon.group(2).lower()
        unit = {"tablespoon": "tbsp", "tablespoons": "tbsp", "teaspoon": "tsp", "teaspoons": "tsp", "cup": "cup", "cups": "cup"}.get(unit, unit)
        return number_token(spoon.group(1).replace(" ", "")) or 1, unit
    if re.search(r"\b(drizzle|sprinkle|dollop|pinch|pat)\b", body, re.I):
        return 1, "tsp"
    if count:
        qty = number_token(count.group(1).replace(" ", "")) or 1
        if re.search(r"\bstrips?\b", body, re.I):
            return qty, "strip"
        if re.search(r"\bslices?\b", body, re.I):
            return qty, "slice"
        if re.search(r"\bwaffles?\b", body, re.I):
            return qty, "waffle"
        if re.search(r"\bchaffles?\b", body, re.I):
            return qty, "chaffle"
        if re.search(r"\bbuns?\b", body, re.I):
            return qty, "bun"
        return qty, "piece"
    return 1, "serving"


def book_from_notes(notes: str) -> str | None:
    calories = re.search(r"Calories:\s*~?\s*([0-9][0-9,\s\-–~]*)", notes, re.I)
    protein = re.search(r"Protein:\s*~?\s*([0-9][0-9,\s\-–~g]*)", notes, re.I)
    if not calories and not protein:
        return None
    bits = []
    if calories:
        bits.append(f"~{calories.group(1).strip(' ~')} cal")
    if protein:
        bits.append(f"P {protein.group(1).strip()}")
    return " · ".join(bits) or None


def book_text(nutrition: dict | None) -> str | None:
    if not nutrition:
        return None
    bits = []
    if nutrition.get("calories"):
        bits.append(f"{nutrition['calories']} cal")
    if nutrition.get("protein"):
        bits.append(f"P {nutrition['protein']}")
    if nutrition.get("fat"):
        bits.append(f"F {nutrition['fat']}")
    if nutrition.get("carbs"):
        bits.append(f"C {nutrition['carbs']}")
    if nutrition.get("estimated_cost"):
        bits.append(str(nutrition["estimated_cost"]))
    return " · ".join(bits) or None


def parse_yield_text(text: str | None) -> dict | None:
    if not text:
        return None
    raw = clean(text)
    if not raw or re.search(r"minutes|budget|friendly|air-fryer|best served|party", raw, re.I):
        return None
    tablespoons = re.search(r"(\d+(?:\.\d+)?)\s+tablespoons?", raw, re.I)
    if tablespoons:
        return {"amount": float(tablespoons.group(1)), "unit": "tbsp"}
    mixed = re.search(r"(\d+)\s*([½⅓⅔¼¾⅛⅜⅝⅞])\s*cups?", raw, re.I)
    if mixed and mixed.group(2) in FRACT:
        return {"amount": int(mixed.group(1)) + FRACT[mixed.group(2)], "unit": "cup"}
    cups = re.search(r"(?:about\s+)?(\d+\s+[½⅓⅔¼¾]|\d+\s*/\s*\d+|[½⅓⅔¼¾]|\d+(?:\.\d+)?)\s+cups?", raw, re.I)
    if cups:
        qty = number_token(cups.group(1).replace(" ", ""))
        if qty:
            return {"amount": qty, "unit": "cup"}
    named = re.search(r"(\d+)\s+(buns?|chaffles?|waffles?|eggs?|chips?|bites?|sticks?|clouds?|wraps?|servings?)", raw, re.I)
    if named:
        unit = named.group(2).lower().rstrip("s")
        if unit in {"egg", "chip", "bite", "stick", "cloud", "wrap"}:
            unit = "piece"
        return {"amount": float(named.group(1)), "unit": unit}
    plain = re.fullmatch(r"(?:about\s+)?(\d+)", raw, re.I)
    if plain:
        return {"amount": float(plain.group(1)), "unit": "serving"}
    return None


def serving_count(recipe: dict) -> float | None:
    made = recipe.get("batchYield") or {}
    if made.get("unit") == "serving":
        return made.get("amount")
    text = clean(f"{recipe.get('servings') or ''} {recipe.get('yield') or ''}")
    match = re.search(r"(\d+)\s+servings?", text, re.I)
    if match:
        return float(match.group(1))
    plain = re.match(r"(\d+)\b", text)
    if plain and made.get("unit") and made.get("unit") != "serving":
        return float(plain.group(1))
    return None


def main():
    file = json.loads(OUT.read_text())
    by_uid = {recipe["uid"]: recipe for recipe in file["recipes"]}
    with zipfile.ZipFile(ZIP) as archive:
        data = json.loads(archive.read("recipes.json"))
        cook = [recipe for recipe in data["recipes"] if recipe.get("category") != "Plate"]
        plates = [recipe for recipe in data["recipes"] if recipe.get("category") == "Plate"]
        report = {"yields": [], "plates": [], "unmatched": [], "flags": []}
        for source in cook:
            stored = by_uid.get(f"girl_come_eat:{source['id']}")
            if not stored:
                report["flags"].append(f"Missing cook recipe {source['title']}")
                continue
            override = YIELDS.get(source["id"])
            made = override[0] if override else parse_yield_text(source.get("yield") or source.get("servings"))
            note = override[1] if override else None
            if source.get("yield") and made is None and not override:
                report["flags"].append(f"No measurable yield for {source['title']}: {source.get('yield')}")
            if made:
                stored["batchYield"] = made
                report["yields"].append({stored["title"]: made})
            else:
                stored.pop("batchYield", None)
            if note:
                stored["yieldNote"] = note
            else:
                stored.pop("yieldNote", None)
            stored["bundleStamp"] = STAMP
            if source["id"] == "golden-grid-waffles":
                ingredients = stored.setdefault("ingredients", [])
                if not any(isinstance(item, dict) and "salt" in (item.get("item") or "").lower() for item in ingredients):
                    ingredients.append({"raw": "Pinch of salt", "item": "salt", "quantity": 1, "quantity_value": 1, "unit": "pinch", "sourced_name": "salt", "sourced_match": "exact"})
                    report["flags"].append("Restored pinch of salt on Golden Grid Waffles.")
            stored["ingredients"] = [item for item in stored.get("ingredients") or [] if not str((item or {}).get("raw") or "").lower().startswith("note:")]
        girl = [recipe for recipe in file["recipes"] if recipe.get("collection") == "girl_come_eat" and recipe.get("filter_course") != "Plate"]
        for recipe in girl:
            recipe["plates"] = []
            recipe.pop("toppings", None)
            for item in recipe.get("ingredients") or []:
                if not isinstance(item, dict):
                    continue
                hit = match_recipe(item.get("item") or item.get("raw") or "", girl)
                if hit and hit["uid"] != recipe["uid"] and (item.get("quantity") or item.get("unit") == "recipe"):
                    item["sourced_recipe"] = hit["uid"]
                    item.pop("sourced_name", None)
                    item.pop("sourced_match", None)
        built = []
        for source in plates:
            lines = drop_bleed(join_lines([line.get("text") or "" for line in source.get("ingredients") or []]))
            parsed = []
            for line in lines:
                parts = re.split(r"\b(topped with|made with)\b", line, maxsplit=1, flags=re.I)
                chunks = [parts[0]]
                if len(parts) == 3:
                    chunks.append(parts[2])
                for index, chunk in enumerate(chunks):
                    chunk = chunk.strip(" ,")
                    if not chunk:
                        continue
                    amount, unit = parse_amount(chunk if index == 0 else chunk)
                    hit = match_recipe(chunk, girl)
                    label = hit["title"] if hit else re.sub(r"\s*\([^)]*\)", "", chunk).strip()
                    if hit and unit == "serving" and "batch" not in chunk.lower():
                        count = serving_count(hit)
                        made = hit.get("batchYield") or {}
                        if count and made.get("unit") and made["unit"] != "serving":
                            amount = amount * (made["amount"] / count)
                            unit = made["unit"]
                    entry = {"label": label[:80], "amount": round(float(amount), 4), "unit": unit}
                    if hit:
                        entry["recipeUid"] = hit["uid"]
                    else:
                        name = library_name(chunk)
                        if name:
                            entry["libraryName"] = name
                            if re.search(r"shredded cheese", chunk, re.I):
                                report["flags"].append(f"{source['title']}: shredded cheese counted as cheddar")
                        else:
                            report["unmatched"].append(f"{source['title']}: {chunk}")
                    parsed.append(entry)
            hearty = [item for item in parsed if item.get("recipeUid") and norm(item["label"]) not in SAUCE_TITLES]
            base = hearty[0] if hearty else None
            toppings = [item for item in parsed if item is not base]
            images = source.get("images") or ([source["image"]] if source.get("image") else [])
            photo = ""
            if images:
                photo = f"{source['id']}.jpg"
                target = PHOTO_DIR / photo
                if not target.exists():
                    target.write_bytes(archive.read(images[0]))
            notes = clean(source.get("notes") or "")
            why = re.search(r"Why This (?:Plate|Recipe) Works:\s*(.*?)(?:Nutrition|$)", notes, re.I | re.S)
            build = re.search(r"Build it Your Way:\s*(.*?)(?:Why This|$)", notes, re.I | re.S)
            book = book_text(source.get("nutrition")) or book_from_notes(notes)
            preset = {"baseUid": base["recipeUid"] if base else "", "toppings": toppings, "book": book}
            if base:
                preset["baseAmount"] = base["amount"]
                preset["baseUnit"] = base["unit"]
                host = by_uid.get(base["recipeUid"])
                if host is not None:
                    host.setdefault("plates", [])
                    plate_uid = f"girl_come_eat:{source['id']}"
                    if plate_uid not in host["plates"]:
                        host["plates"].append(plate_uid)
                    have = {(item.get("label"), item.get("unit"), item.get("recipeUid"), item.get("libraryName")) for item in host.get("toppings") or []}
                    extra = []
                    for item in toppings:
                        key = (item.get("label"), item.get("unit"), item.get("recipeUid"), item.get("libraryName"))
                        if key not in have:
                            extra.append(item)
                            have.add(key)
                    if extra:
                        host["toppings"] = [*(host.get("toppings") or []), *extra]
            built.append(
                {
                    "uid": f"girl_come_eat:{source['id']}",
                    "id": source["id"],
                    "title": source["title"],
                    "collection": "girl_come_eat",
                    "collection_name": "Girl Come Eat",
                    "author": "Shelli Murray",
                    "image_url": f"photos/girl-come-eat/{photo}" if photo else None,
                    "description": clean(why.group(1))[:420] if why else None,
                    "ingredients": [],
                    "instructions": [],
                    "notes": [f"Build it your way: {clean(build.group(1))[:420]}"] if build else None,
                    "servings": None,
                    "yield": None,
                    "categories": ["Girl Come Eat", "Plate"],
                    "tags": ["Girl Come Eat", "Plate"],
                    "date_published": "2026-12-01",
                    "filter_course": "Plate",
                    "bookNutrition": book,
                    "preset": preset,
                    "bundleStamp": STAMP,
                }
            )
            report["plates"].append({"title": source["title"], "base": base["label"] if base else None, "toppings": [item["label"] for item in toppings]})
        file["recipes"] = [recipe for recipe in file["recipes"] if not (recipe.get("collection") == "girl_come_eat" and recipe.get("filter_course") == "Plate")]
        file["recipes"].extend(built)
        counts = {}
        for recipe in file["recipes"]:
            key = recipe.get("collection") or "unknown"
            counts[key] = counts.get(key, 0) + 1
        meta = file.setdefault("metadata", {})
        meta["recipe_count"] = len(file["recipes"])
        meta["counts_per_collection"] = counts
        meta["last_updated"] = "2026-12-01"
        OUT.write_text(json.dumps(file, indent=1, ensure_ascii=False) + "\n")
        Path("/workspace/artifacts/girl-plates-report.json").write_text(json.dumps(report, indent=2))
        print(json.dumps({"plates": len(built), "yields": len(report["yields"]), "unmatched": len(report["unmatched"]), "total": len(file["recipes"])}, indent=2))


if __name__ == "__main__":
    main()
