"""Fold Girl Come Eat fix JSON into the bundled recipe and ingredient files.

Idempotent. Do not hand-edit all_recipes.json or ingredients.json.
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXES = ROOT / "fixes"
RECIPES = ROOT / "public" / "all_recipes.json"
LIBRARY = ROOT / "src" / "lib" / "sourced" / "ingredients.json"
STAMP = "gce-2026-12-fixes-1"


def load(path: Path):
    return json.loads(path.read_text())


def save(path: Path, data, indent: int):
    path.write_text(json.dumps(data, indent=indent, ensure_ascii=False) + "\n")


def raw_of(line) -> str:
    if isinstance(line, str):
        return line
    return str(line.get("raw") or "")


def buckets(recipe):
    found = []
    ingredients = recipe.get("ingredients")
    if isinstance(ingredients, list):
        found.append(ingredients)
    for section in recipe.get("ingredient_sections") or []:
        items = section.get("items") if isinstance(section, dict) else None
        if isinstance(items, list):
            found.append(items)
    estimated = recipe.get("estimated_ingredients")
    if isinstance(estimated, list):
        found.append(estimated)
    return found


def hits(recipe, match: str):
    found = []
    for bucket in buckets(recipe):
        for index, line in enumerate(bucket):
            raw = raw_of(line)
            if raw == match or (match and raw.startswith(match)):
                found.append((bucket, index, raw == match))
    exact = [hit for hit in found if hit[2]]
    return exact or found


def main() -> int:
    recipes_file = load(RECIPES)
    library = load(LIBRARY)
    by_uid = {recipe["uid"]: recipe for recipe in recipes_file["recipes"]}
    names = {row["name"] for row in library}
    touched = set()
    failed = []
    counts = {}

    additions = load(FIXES / "05_library_additions.json")
    added = 0
    for row in additions["rows"]:
        hidden = {key: row[key] for key in row if key.startswith("_")}
        if hidden:
            print(f"library note {row['name']}: {json.dumps(hidden, ensure_ascii=False)}")
        if row["name"] in names:
            if row.get("_verified") is False:
                for current in library:
                    if current["name"] == row["name"]:
                        current["priceUnverified"] = True
            continue
        clean = {key: value for key, value in row.items() if not key.startswith("_")}
        if row.get("_verified") is False:
            clean["priceUnverified"] = True
        library.append(clean)
        names.add(row["name"])
        added += 1
    relinked = 0
    remaps = [(item["from"], item["to"]) for item in additions["relinkOnly"] if "(" not in item["from"]]
    for recipe in recipes_file["recipes"]:
        if recipe.get("collection") != "girl_come_eat":
            continue
        changed = False
        for bucket in buckets(recipe):
            for line in bucket:
                if not isinstance(line, dict):
                    continue
                for source, target in remaps:
                    if line.get("sourced_name") == source:
                        line["sourced_name"] = target
                        changed = True
                        relinked += 1
        for key in ("toppings",):
            for topping in recipe.get(key) or []:
                if isinstance(topping, dict):
                    for source, target in remaps:
                        if topping.get("libraryName") == source:
                            topping["libraryName"] = target
                            changed = True
                            relinked += 1
        preset = recipe.get("preset")
        if isinstance(preset, dict):
            for topping in preset.get("toppings") or []:
                if isinstance(topping, dict):
                    for source, target in remaps:
                        if topping.get("libraryName") == source:
                            topping["libraryName"] = target
                            changed = True
                            relinked += 1
        if changed:
            touched.add(recipe["uid"])
    counts["05 library rows added"] = added
    counts["05 relinks"] = relinked

    yields = load(FIXES / "01_yields.json")
    for entry in yields["batchYields"]:
        recipe = by_uid.get(entry["uid"])
        if not recipe:
            failed.append(f"yield missing {entry['uid']}")
            continue
        recipe["batchYield"] = {
            "amount": entry["batchYield"]["amount"],
            "unit": entry["batchYield"]["unit"],
            "estimated": bool(entry.get("estimated")),
            "reason": entry.get("reason") or "",
        }
        recipe["yieldNote"] = entry.get("yieldNote")
        touched.add(recipe["uid"])
    for entry in yields["cleanYieldStrings"]:
        recipe = by_uid.get(entry["uid"])
        if not recipe:
            failed.append(f"yield string missing {entry['uid']}")
            continue
        recipe["yield"] = entry.get("yield")
        recipe["servings"] = entry.get("servings")
        touched.add(recipe["uid"])
    counts["01 yields"] = len(yields["batchYields"])
    counts["01 yield strings"] = len(yields["cleanYieldStrings"])

    ops = load(FIXES / "02_ingredient_fixes.json")["ops"]
    done = 0
    for op in ops:
        recipe = by_uid.get(op["uid"])
        if not recipe:
            failed.append(f"op missing recipe {op['uid']}")
            continue
        if op["op"] == "insert":
            line = dict(op["line"])
            if op.get("estimated") is not None:
                line["estimated"] = op["estimated"]
            if op.get("reason"):
                line["reason"] = op["reason"]
            already = any(raw_of(item) == line.get("raw") for bucket in buckets(recipe) for item in bucket)
            if already:
                done += 1
                continue
            placed = hits(recipe, op["afterRaw"])
            if len(placed) != 1:
                failed.append(f"insert {op['uid']} after {op['afterRaw']!r} hits {len(placed)}")
                continue
            bucket, index, _exact = placed[0]
            bucket.insert(index + 1, line)
            touched.add(recipe["uid"])
            done += 1
            continue
        matched = hits(recipe, op["matchRaw"])
        if op["op"] == "update" and not matched and (op.get("set") or {}).get("raw"):
            already = hits(recipe, op["set"]["raw"])
            if len(already) == 1:
                done += 1
                continue
        if op["op"] == "remove":
            if not matched:
                done += 1
                continue
            if len(matched) != 1:
                failed.append(f"remove {op['uid']} {op['matchRaw']!r} hits {len(matched)}")
                continue
            bucket, index, _exact = matched[0]
            bucket.pop(index)
            touched.add(recipe["uid"])
            done += 1
            continue
        if len(matched) != 1:
            failed.append(f"update {op['uid']} {op['matchRaw']!r} hits {len(matched)}")
            continue
        bucket, index, _exact = matched[0]
        line = bucket[index]
        if isinstance(line, str):
            line = {"raw": line}
            bucket[index] = line
        for key, value in (op.get("set") or {}).items():
            if value is None:
                line.pop(key, None)
            else:
                line[key] = value
        if "estimated" in op:
            line["estimated"] = op["estimated"]
        if op.get("reason"):
            line["reason"] = op["reason"]
        touched.add(recipe["uid"])
        done += 1
    counts["02 ops"] = done

    plates = load(FIXES / "03_pantry_plates.json")["plates"]
    for plate in plates:
        recipe = by_uid.get(plate["uid"])
        if not recipe:
            failed.append(f"pantry plate missing {plate['uid']}")
            continue
        recipe["title"] = plate["title"]
        recipe["ingredients"] = plate["ingredients"]
        recipe["instructions"] = plate["instructions"]
        recipe["batchYield"] = plate["batchYield"]
        recipe["yieldNote"] = plate.get("yieldNote")
        if plate.get("bookNutrition") is not None:
            recipe["bookNutrition"] = plate["bookNutrition"]
        book = recipe.get("preset", {}).get("book") if isinstance(recipe.get("preset"), dict) else None
        recipe["preset"] = {
            "baseUid": plate["uid"],
            "baseAmount": 1,
            "baseUnit": "plate",
            "toppings": [],
            "book": book,
        }
        touched.add(recipe["uid"])
    counts["03 pantry plates"] = len(plates)

    topping_plates = load(FIXES / "04_plate_topping_fixes.json")["plates"]
    for plate in topping_plates:
        recipe = by_uid.get(plate["uid"])
        if not recipe:
            failed.append(f"topping plate missing {plate['uid']}")
            continue
        preset = recipe.get("preset") if isinstance(recipe.get("preset"), dict) else {"baseUid": "", "toppings": []}
        preset["toppings"] = plate["toppings"]
        if plate.get("base"):
            preset["baseAmount"] = plate["base"]["baseAmount"]
            preset["baseUnit"] = plate["base"]["baseUnit"]
        recipe["preset"] = preset
        if plate.get("bookNutrition"):
            recipe["bookNutrition"] = plate["bookNutrition"]
        touched.add(recipe["uid"])
    counts["04 topping plates"] = len(topping_plates)

    books = load(FIXES / "06_book_nutrition.json")["entries"]
    for entry in books:
        recipe = by_uid.get(entry["uid"])
        if not recipe:
            failed.append(f"book missing {entry['uid']}")
            continue
        recipe["book"] = {
            "calories": entry.get("calories"),
            "proteinG": entry.get("proteinG"),
            "fatG": entry.get("fatG"),
            "carbsG": entry.get("carbsG"),
            "cost": entry.get("cost"),
            "basis": entry.get("basis"),
            "compareAs": entry.get("compareAs"),
        }
        touched.add(recipe["uid"])
    counts["06 book"] = len(books)

    asides = load(FIXES / "07_asides.json")["entries"]
    for entry in asides:
        recipe = by_uid.get(entry["uid"])
        if not recipe:
            failed.append(f"asides missing {entry['uid']}")
            continue
        recipe["asides"] = entry.get("asides") or []
        touched.add(recipe["uid"])
    counts["07 asides"] = len(asides)

    for uid in touched:
        recipe = by_uid.get(uid)
        if recipe and recipe.get("collection") == "girl_come_eat":
            recipe["bundleStamp"] = STAMP
    counts["stamped"] = len(touched)

    meta = recipes_file.setdefault("metadata", {})
    meta["recipe_count"] = len(recipes_file["recipes"])
    save(RECIPES, recipes_file, 1)
    save(LIBRARY, library, 2)

    print("counts")
    for key, value in counts.items():
        print(f"  {key}: {value}")
    print(f"ops failed: {len(failed)}")
    for item in failed:
        print(f"  FAIL {item}")

    check = subprocess.run(["node", "scripts/check-gce-book.mjs"], cwd=ROOT, text=True, capture_output=True)
    sys.stdout.write(check.stdout)
    sys.stderr.write(check.stderr)
    if failed:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
