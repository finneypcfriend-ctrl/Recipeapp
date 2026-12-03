import { emitCloud } from "@/lib/cloud/bridge";

/** Built-in food tags, plus any tag saved on an ingredient. */
const TAGS: Record<string, string> = {
  "BBQ sauce (G Hughes sugar free)": "Condiment",
  "BBQ sauce (G Hughes tex mex)": "Condiment",
  "sweet chili sauce (G Hughes)": "Condiment",
  "chili garlic sauce": "Condiment",
  "hot sauce": "Condiment",
  "hot sauce (Cholula green)": "Condiment",
  "sf ketchup": "Condiment",
  mustard: "Condiment",
  "mustard (stone ground)": "Condiment",
  salsa: "Condiment",
  "taco sauce (Smash Kitchen mild)": "Condiment",
  "taco sauce (Smash Kitchen medium)": "Condiment",
  "ranch dressing": "Condiment",
  "ranch dressing (Great Value)": "Condiment",
  "ranch seasoning": "Condiment",
  tamari: "Condiment",
  "sf relish": "Condiment",
  "dill relish": "Condiment",
  "cranberry orange relish": "Condiment",
  "pickles (dill chips)": "Ferments/Pickled",
  "pickled jalapeno": "Ferments/Pickled",
  "banana peppers (pickled)": "Ferments/Pickled",
  "banana pepper rings (Vlasic)": "Ferments/Pickled",
  "pork rinds": "Meat",
  "fermented black beans": "Ferments/Pickled",
  sauerkraut: "Ferments/Pickled",
  "olives (pimento-stuffed)": "Ferments/Pickled",
  acv: "Ferments/Pickled",
  "apple cider vinegar (White House)": "Ferments/Pickled",
  "tortilla (Mission zero net carb)": "Pantry",
  "taco seasoning": "Pantry",
  "taco seasoning medium": "Pantry",
  "coconut aminos": "Condiment",
  "green beans": "Produce",
  "broccoli (frozen)": "Produce",
  "cauliflower (frozen)": "Produce",
  "green beans (frozen)": "Produce",
  "Boursin garlic & herb": "Dairy",
  kimchi: "Ferments/Pickled",
  "liquid smoke": "Condiment",
};

const FOOD_KEY = "recipes.ingredient-food-tags";
const FOOD_EVENT = "food-tags";
let foodPublisher: ((tags: Record<string, string>) => void) | null = null;
const SUPPLEMENT_KEY = "recipes.supplement-tags";
const SUPPLEMENT_EVENT = "supplement-tags";
let applyingSupplements = false;
let supplementPublisher: ((names: string[]) => void) | null = null;
const RESTOCK_KEY = "recipes.restock-tags";
const RESTOCK_EVENT = "restock-tags";
let publishingRestock = false;
let restockPublisher: ((names: string[]) => void) | null = null;
const RESTOCK_KEEP_KEY = "recipes.restock-keep-2026-12-01";
const RESTOCK_KEEP = ["taco sauce (Smash Kitchen mild)", "taco sauce (Smash Kitchen medium)"];
const RESTOCK_FERMENT_KEY = "recipes.restock-ferment-2026-12-03";
const RESTOCK_FERMENT = ["sauerkraut", "olives (pimento-stuffed)"];
const RESTOCK_HALF_KEY = "recipes.restock-half-2026-12-03";
const RESTOCK_HALF = ["half and half"];
const RESTOCK_ADDED_KEY = "recipes.restock-added-2026-12-03";
const RESTOCK_ADDED = ["broccoli (frozen)", "cauliflower (frozen)", "green beans (frozen)", "pork sausage (breakfast)", "Boursin garlic & herb"];
const STORE_KEY = "recipes.in-person-stores";

export function libraryTag(name: string): string | undefined {
  return TAGS[name];
}

export function savedFoodTag(name: string): string | undefined {
  const saved = loadFood()[name];
  return saved?.trim() || undefined;
}

export function setFoodPublisher(publish: (tags: Record<string, string>) => void) {
  foodPublisher = publish;
}

export function loadFoodTags(): Record<string, string> {
  return loadFood();
}

export function applyAccountFoodTags(tags: Record<string, string>) {
  const next: Record<string, string> = {};
  for (const [name, value] of Object.entries(tags)) {
    if (typeof value === "string" && value.trim()) next[name] = value.trim();
  }
  saveFood(next);
}

export function setFoodTag(name: string, category: string) {
  const next = loadFood();
  const value = category.trim();
  if (!value) delete next[name];
  else next[name] = value;
  saveFood(next);
  foodPublisher?.(next);
}

export function customFoodTags(): string[] {
  return [...new Set(Object.values(loadFood()).map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export const FOOD_TAGS = ["Meat", "Dairy", "Fats", "Produce", "Condiment", "Ferments/Pickled", "Pantry", "Other"];
export const USE_TAGS = ["BAP", "Restock", "Supplement"];

export function foodChoices(): string[] {
  const next = [...FOOD_TAGS];
  for (const tag of customFoodTags()) {
    if (!next.includes(tag)) next.push(tag);
  }
  return next;
}

/** First visit copies the current plate list so Restock does not start empty. */
export function seedRestock(names: string[]) {
  if (typeof localStorage === "undefined" || localStorage.getItem(RESTOCK_KEY) != null) return;
  const unique = [...new Set(names.filter(Boolean))];
  localStorage.setItem(RESTOCK_KEY, JSON.stringify(unique));
  window.dispatchEvent(new Event(RESTOCK_EVENT));
}

export function setRestockPublisher(publish: (names: string[]) => void) {
  restockPublisher = publish;
}

function uniqueNames(names: string[]): string[] {
  return [...new Set(names.filter((name) => typeof name === "string" && name.trim()))];
}

function storeRestock(names: string[]) {
  localStorage.setItem(RESTOCK_KEY, JSON.stringify(uniqueNames(names)));
  window.dispatchEvent(new Event(RESTOCK_EVENT));
}

/** Logged-in list from the profile. Adds any new built-in items, then saves that back if it grew. */
export function applyAccountRestock(names: string[], publish = true) {
  storeRestock(names);
  const next = restockNames();
  const incoming = uniqueNames(names);
  if (!publish || publishingRestock) return next;
  if (next.length === incoming.length && next.every((name) => incoming.includes(name))) return next;
  publishingRestock = true;
  restockPublisher?.(next);
  publishingRestock = false;
  return next;
}

export function restockNames(): string[] {
  const names = readNames(RESTOCK_KEY);
  if (typeof localStorage === "undefined") return names;
  const next = [...names];
  const add = (name: string) => {
    if (!next.includes(name)) next.push(name);
  };
  if (localStorage.getItem(RESTOCK_KEEP_KEY) !== "1") {
    for (const name of RESTOCK_KEEP) add(name);
    localStorage.setItem(RESTOCK_KEEP_KEY, "1");
  }
  if (localStorage.getItem(RESTOCK_FERMENT_KEY) !== "1") {
    for (const name of RESTOCK_FERMENT) add(name);
    localStorage.setItem(RESTOCK_FERMENT_KEY, "1");
  }
  if (localStorage.getItem(RESTOCK_HALF_KEY) !== "1") {
    for (const name of RESTOCK_HALF) add(name);
    localStorage.setItem(RESTOCK_HALF_KEY, "1");
  }
  if (localStorage.getItem(RESTOCK_ADDED_KEY) !== "1") {
    for (const name of RESTOCK_ADDED) add(name);
    localStorage.setItem(RESTOCK_ADDED_KEY, "1");
  }
  if (next.length !== names.length) localStorage.setItem(RESTOCK_KEY, JSON.stringify(next));
  return next;
}

export function isRestock(name: string): boolean {
  return restockNames().includes(name);
}

export function setRestock(name: string, on: boolean) {
  const next = restockNames().filter((item) => item !== name);
  if (on) next.push(name);
  storeRestock(next);
  if (!publishingRestock) restockPublisher?.(next);
}

export function loadInPersonStores(): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}") as Record<string, unknown>;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const next: Record<string, string> = {};
    for (const [name, value] of Object.entries(raw)) {
      if (typeof value === "string" && value.trim()) next[name] = value.trim();
    }
    return next;
  } catch {
    return {};
  }
}

export function inPersonStore(name: string): string {
  return loadInPersonStores()[name] ?? "";
}

export function saveInPersonStores(stores: Record<string, string>) {
  const next: Record<string, string> = {};
  for (const [name, value] of Object.entries(stores)) {
    if (typeof value === "string" && value.trim()) next[name] = value.trim();
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("in-person-stores"));
}

export function setInPersonStore(name: string, place: string) {
  const next = loadInPersonStores();
  const value = place.trim();
  if (value) next[name] = value;
  else delete next[name];
  localStorage.setItem(STORE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("in-person-stores"));
  emitCloud({ inPersonStores: next });
}

export function seedSupplements(names: string[]) {
  if (typeof localStorage === "undefined" || localStorage.getItem(SUPPLEMENT_KEY) != null) return;
  localStorage.setItem(SUPPLEMENT_KEY, JSON.stringify([...new Set(names.filter(Boolean))]));
}

export function setSupplementPublisher(publish: (names: string[]) => void) {
  supplementPublisher = publish;
}

export function supplementNames(): string[] {
  return readNames(SUPPLEMENT_KEY);
}

export function isSupplement(name: string): boolean {
  return supplementNames().includes(name);
}

export function setSupplement(name: string, on: boolean) {
  const next = supplementNames().filter((item) => item !== name);
  if (on) next.push(name);
  localStorage.setItem(SUPPLEMENT_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(SUPPLEMENT_EVENT));
  if (!applyingSupplements) supplementPublisher?.(next);
}

export function replaceSupplementTags(names: string[]) {
  if (typeof localStorage === "undefined") return;
  applyingSupplements = true;
  localStorage.setItem(SUPPLEMENT_KEY, JSON.stringify([...new Set(names.filter(Boolean))]));
  window.dispatchEvent(new Event(SUPPLEMENT_EVENT));
  applyingSupplements = false;
}

function readNames(key: string): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === "string" && Boolean(name)) : [];
  } catch {
    return [];
  }
}

function loadFood(): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(FOOD_KEY) || "{}") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const next: Record<string, string> = {};
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === "string" && value.trim()) next[name] = value.trim();
    }
    return next;
  } catch {
    return {};
  }
}

function saveFood(tags: Record<string, string>) {
  localStorage.setItem(FOOD_KEY, JSON.stringify(tags));
  window.dispatchEvent(new Event(FOOD_EVENT));
}
