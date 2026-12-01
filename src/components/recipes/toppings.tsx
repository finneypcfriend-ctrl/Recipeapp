import { useEffect, useMemo, useState } from "react";
import type { PlanBatch, PlannedMeal } from "@/lib/plans/model";
import { convertAmount } from "@/lib/plans/portion";
import { formatAmount } from "@/lib/recipes/amount";
import type { Recipe, RecipeTopping } from "@/lib/recipes/types";
import { addMacros, emptyMacros } from "@/lib/sourced";
import { formatMealLine, mealMacros, toppingMath } from "@/lib/sourced/meal";

const UNITS = ["tbsp", "tsp", "cup", "g", "oz", "serving", "piece", "slice", "strip", "waffle", "bun"];
export const TOPPING_DRAFT_KEY = "layng-topping-draft";

type Row = RecipeTopping & { on: boolean; key: string; batchId?: string; settled?: boolean };

export function ToppingBoard({
  recipe,
  catalog,
  batches,
  meals,
  onOpen,
  onAdd,
  onCustomize,
}: {
  recipe: Recipe;
  catalog: ReadonlyMap<string, Recipe>;
  batches?: PlanBatch[];
  meals?: PlannedMeal[];
  onOpen: (uid: string) => void;
  onAdd?: (toppings: Array<RecipeTopping & { batchId?: string }>) => void;
  onCustomize?: (recipeUid: string) => void;
}) {
  const suggestions = recipe.preset?.toppings?.length ? recipe.preset.toppings : recipe.toppings ?? [];
  const base = recipe.preset?.baseUid ? catalog.get(recipe.preset.baseUid) : recipe;
  const [rows, setRows] = useState<Row[]>(() => restoreRows(recipe.uid, suggestions, Boolean(recipe.preset)));
  const [editing, setEditing] = useState<string | null>(() => restoreFocus(recipe.uid));
  const [sheet, setSheet] = useState<Row | null>(null);
  useEffect(() => {
    const draft = readDraft();
    if (draft?.uid === recipe.uid) sessionStorage.removeItem(TOPPING_DRAFT_KEY);
  }, [recipe.uid]);
  const chosen = rows.filter((row) => row.on);
  const totals = useMemo(() => {
    let macros = base ? mealMacros(base, catalog).macros : emptyMacros();
    const made = batches ?? [];
    for (const row of chosen) macros = addMacros(macros, toppingMath({ ...row, libraryName: row.libraryName || undefined, recipeUid: row.recipeUid || undefined }, catalog, made)?.macros ?? emptyMacros());
    return macros;
  }, [base, batches, catalog, chosen]);
  if (!suggestions.length && !recipe.preset) return null;

  const commit = (picked: Row[]) => onAdd?.(picked.filter((row) => row.on));
  const ask = (current: Row[]) => {
    const next = current.find((row) => row.on && row.recipeUid && !row.batchId && !row.settled);
    if (!next) commit(current);
    else setSheet(next);
  };

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-display text-xl font-semibold">Toppings & sides</h3>
      {recipe.preset?.baseUid ? (
        <button type="button" onClick={() => onOpen(recipe.preset!.baseUid)} className="text-left text-sm font-semibold text-tomato underline">
          Base: {catalog.get(recipe.preset.baseUid)?.title || "Recipe"}
          {recipe.preset.baseAmount ? ` · ${formatAmount(recipe.preset.baseAmount)} ${recipe.preset.baseUnit || ""}` : ""}
        </button>
      ) : null}
      {recipe.bookNutrition ? <p className="text-sm text-muted">Book says {recipe.bookNutrition}</p> : null}
      {recipe.yieldNote ? <p className="text-sm text-muted">{recipe.yieldNote}</p> : null}
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            aria-pressed={row.on}
            onClick={() => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, on: !item.on } : item)))}
            className={`h-11 rounded-full border px-3 text-sm font-semibold ${row.on ? "border-tomato bg-tomato text-tomato-ink" : "border-line bg-surface"}`}
          >
            {row.label} · {formatAmount(row.amount)} {row.unit}
          </button>
        ))}
      </div>
      {chosen.map((row) => (
        <div key={row.key} className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{row.label}</span>
          <button type="button" onClick={() => setEditing(editing === row.key ? null : row.key)} className="h-9 rounded-full border border-line px-3 text-sm">
            {formatAmount(row.amount)} {row.unit}
          </button>
          {row.recipeUid ? (
            <button type="button" onClick={() => onOpen(row.recipeUid!)} className="text-sm font-semibold text-tomato underline">
              View recipe
            </button>
          ) : null}
          {editing === row.key ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, amount: Math.max(0.25, Math.round((item.amount - 0.25) * 4) / 4) } : item)))} className="size-9 rounded-full border border-line">−</button>
              <button type="button" onClick={() => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, amount: Math.round((item.amount + 0.25) * 4) / 4 } : item)))} className="size-9 rounded-full border border-line">+</button>
              <select
                value={row.unit}
                onChange={(event) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, unit: event.target.value } : item)))}
                className="h-9 rounded-full border border-line bg-surface px-2 text-sm"
              >
                {[row.unit, ...UNITS.filter((unit) => unit !== row.unit)].map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      ))}
      {chosen.length && onAdd ? (
        <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-2 border-t border-line bg-bg px-4 py-3">
          <p className="min-w-0 flex-1 text-xs text-muted">{formatMealLine(totals)}{base ? "" : ""}</p>
          <button type="button" onClick={() => setRows((current) => current.map((item) => ({ ...item, on: false })))} className="h-11 rounded-full border border-line px-3 text-sm font-semibold">Cancel</button>
          <button type="button" onClick={() => ask(rows)} className="h-11 rounded-full bg-tomato px-4 text-sm font-semibold text-tomato-ink">
            Add to plan
          </button>
        </div>
      ) : null}
      {sheet?.recipeUid ? (
        <BatchChoice
          topping={sheet}
          batches={(batches ?? []).filter((batch) => batch.recipeUid === sheet.recipeUid)}
          meals={meals ?? []}
          recipe={catalog.get(sheet.recipeUid)}
          onUse={(batchId) => {
            const next = rows.map((row) => (row.key === sheet.key ? { ...row, batchId, settled: true } : row));
            setRows(next);
            setSheet(null);
            ask(next);
          }}
          onDefault={() => {
            const next = rows.map((row) => (row.key === sheet.key ? { ...row, settled: true } : row));
            setRows(next);
            setSheet(null);
            ask(next);
          }}
          onCustomize={() => {
            saveDraft(recipe.uid, rows, sheet.recipeUid || "");
            if (sheet.recipeUid) onCustomize?.(sheet.recipeUid);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </section>
  );
}

function restoreRows(uid: string, suggestions: RecipeTopping[], preset: boolean): Row[] {
  const draft = readDraft();
  if (draft?.uid === uid && Array.isArray(draft.rows) && draft.rows.length) return draft.rows;
  return suggestions.map((item, index) => ({ ...item, on: preset, key: `${item.label}-${index}` }));
}

function restoreFocus(uid: string): string | null {
  const draft = readDraft();
  if (draft?.uid !== uid || !draft.focus) return null;
  const row = draft.rows?.find((item) => item.recipeUid === draft.focus && item.on);
  return row?.key ?? null;
}

function readDraft(): { uid?: string; focus?: string; rows?: Row[]; planId?: string; date?: string; slot?: string; personId?: string; mealId?: string } | null {
  try {
    const raw = sessionStorage.getItem(TOPPING_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as { uid?: string; focus?: string; rows?: Row[]; planId?: string; date?: string; slot?: string; personId?: string; mealId?: string }) : null;
  } catch {
    return null;
  }
}

export function rememberReturn(route: { planId: string; date: string; slot: string; uid: string; personId?: string; mealId?: string }) {
  const draft = readDraft() ?? {};
  sessionStorage.setItem(TOPPING_DRAFT_KEY, JSON.stringify({ ...draft, ...route }));
}

export function takeReturn(planId: string): { planId: string; date: string; slot: string; uid: string; personId?: string; mealId?: string } | null {
  const draft = readDraft();
  if (!draft || draft.planId !== planId || !draft.uid || !draft.date || !draft.slot) return null;
  return { planId: draft.planId, date: draft.date, slot: draft.slot, uid: draft.uid, personId: draft.personId, mealId: draft.mealId };
}

function saveDraft(uid: string, rows: Row[], focus: string) {
  const existing = readDraft() ?? {};
  sessionStorage.setItem(TOPPING_DRAFT_KEY, JSON.stringify({ ...existing, uid, rows, focus }));
}

function BatchChoice({
  topping,
  batches,
  meals,
  recipe,
  onUse,
  onDefault,
  onCustomize,
  onClose,
}: {
  topping: RecipeTopping;
  batches: PlanBatch[];
  meals: PlannedMeal[];
  recipe: Recipe | undefined;
  onUse: (batchId: string) => void;
  onDefault: () => void;
  onCustomize: () => void;
  onClose: () => void;
}) {
  const made = recipe?.batchYield;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-card border border-line bg-surface p-4" onClick={(event) => event.stopPropagation()}>
        <p className="font-display text-lg font-semibold">{topping.label}</p>
        <p className="mt-1 text-sm text-muted">This is made as a batch. The meal only takes {formatAmount(topping.amount)} {topping.unit}.</p>
        <div className="mt-3 flex flex-col gap-2">
          {batches.map((batch) => (
            <button key={batch.id} type="button" onClick={() => onUse(batch.id)} className="h-11 rounded-full bg-tomato px-3 text-left text-sm font-semibold text-tomato-ink">
              Use this plan's {batch.title}{leftLabel(batch, meals, made)}
            </button>
          ))}
          <button type="button" onClick={onDefault} className="h-11 rounded-full border border-line px-3 text-left text-sm font-semibold">
            Use default{made ? ` · ${formatAmount(made.amount)} ${made.unit}` : ""}
          </button>
          <button type="button" onClick={onCustomize} className="h-11 rounded-full border border-line px-3 text-left text-sm font-semibold">Customize</button>
        </div>
      </div>
    </div>
  );
}

function leftLabel(batch: PlanBatch, meals: PlannedMeal[], made: { amount: number; unit: string } | null | undefined): string {
  const unit = batch.yieldUnit || made?.unit;
  const amount = batch.yieldAmount || made?.amount;
  if (!unit || !(amount && amount > 0)) return "";
  let used = 0;
  let known = true;
  for (const meal of meals) {
    for (const topping of meal.toppings ?? []) {
      if (topping.batchId !== batch.id) continue;
      const same = topping.unit === unit ? topping.amount : convertAmount(topping.amount, topping.unit, unit);
      if (same == null) known = false;
      else used += same;
    }
  }
  if (!known) return "";
  const left = Math.round((amount - used) * 100) / 100;
  return ` (${formatAmount(Math.max(0, left))} ${unit} left)`;
}
