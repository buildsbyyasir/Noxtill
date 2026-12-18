"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { SlideDrawer } from "@/components/dashboard/slide-drawer";
import { useSession } from "@/lib/session";
import { formatCurrency, formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { ApiError } from "@/lib/api-client";
import { fetchProducts } from "@/lib/products-api";
import { useInventorySearch } from "@/components/inventory/inventory-drawer-context";
import {
  adjustIngredient,
  createIngredient,
  fetchIngredientMovements,
  fetchIngredients,
  fetchMenuSummary,
  fetchModifierGroups,
  fetchRecipe,
  groupRule,
  QTY_INPUT,
  saveModifierGroups,
  saveRecipe,
  SIGNED_MONEY_INPUT,
  SIGNED_QTY_INPUT,
  updateIngredient,
  type AdjustKind,
  type Ingredient,
  type ModifierGroupInput,
} from "@/lib/menu-api";

const fieldLabel: React.CSSProperties = { display: "block", fontSize: 11, fontWeight: 700, color: "var(--app-text-disabled)", marginBottom: 5 };
const fieldStyle: React.CSSProperties = { width: "100%", border: "1px solid var(--app-border)", borderRadius: 11, padding: 11, fontSize: 13, fontWeight: 600, color: "var(--app-text-muted)", background: "var(--app-surface)", minHeight: 44 };
const smallOutline: React.CSSProperties = { border: "1px solid var(--app-border)", background: "var(--app-surface)", borderRadius: 9, padding: "8px 11px", fontSize: 11.5, fontWeight: 700, color: "var(--app-text-muted)", minHeight: 40 };
const primaryBtn: React.CSSProperties = { border: 0, background: "var(--app-primary)", borderRadius: 11, padding: "11px 18px", fontSize: 12.5, fontWeight: 800, color: "#fff", minHeight: 44 };
const card: React.CSSProperties = { border: "1px solid var(--app-border)", background: "var(--app-surface)", borderRadius: 14 };
const muted: React.CSSProperties = { color: "var(--app-text-faintest)" };

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

/** Keeps a decimal text box to digits and the allowed number of places. */
function decimalChange(pattern: RegExp, set: (v: string) => void) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value.trim();
    if (v === "" || pattern.test(v)) set(v);
  };
}

const MOVE_LABEL: Record<string, string> = { sale: "Sold", receive: "Received", waste: "Wasted", adjust: "Adjusted", count: "Counted" };

export function MenuView() {
  const [tab, setTab] = useState<"ingredients" | "recipes">("ingredients");
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        {([
          ["ingredients", "Ingredients"],
          ["recipes", "Recipes & options"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            style={{ ...smallOutline, background: tab === key ? "var(--app-primary)" : "var(--app-surface)", color: tab === key ? "#fff" : "var(--app-text-muted)", borderColor: tab === key ? "var(--app-primary)" : "var(--app-border)" }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "ingredients" ? <IngredientsTab /> : <RecipesTab />}
    </div>
  );
}

// ── Ingredients ─────────────────────────────────────────────────────────────

function IngredientsTab() {
  const session = useSession();
  const currency = session.business.currency;
  const qc = useQueryClient();
  const [showInactive, setShowInactive] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: rows = [], isLoading, isError, refetch } = useQuery({ queryKey: ["menu-ingredients", showInactive], queryFn: () => fetchIngredients(showInactive) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["menu-ingredients"] });
  const { query } = useInventorySearch();
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;
  const open = rows.find((r) => r.id === openId) ?? null;
  const lowCount = rows.filter((r) => r.low && r.active).length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <div>
          <div className="text-[15px] font-extrabold" style={{ color: "var(--app-text)" }}>Ingredients</div>
          <div className="text-[12px]" style={muted}>
            {rows.length} ingredient{rows.length === 1 ? "" : "s"}
            {lowCount ? `, ${lowCount} at or below reorder level` : ""}. Sales of recipe items take these out of stock automatically.
          </div>
        </div>
        <label className="ms-auto flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: "var(--app-text-muted)" }}>
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show archived
        </label>
        <button type="button" onClick={() => setCreating(true)} className="flex items-center gap-1.5" style={primaryBtn}>
          <Plus className="h-4 w-4" aria-hidden /> New ingredient
        </button>
      </div>

      {isLoading && <p className="text-[13px]" style={muted}>Loading…</p>}
      {isError && (
        <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>
          Couldn&apos;t load ingredients. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      )}
      {!isLoading && !isError && rows.length === 0 && (
        <div className="rounded-[14px] p-8 text-center" style={{ border: "1px dashed var(--app-border-strong)" }}>
          <div className="text-[14px] font-extrabold" style={{ color: "var(--app-text)" }}>No ingredients yet</div>
          <p className="m-0 mt-1 text-[12.5px]" style={muted}>Add what your kitchen stocks (buns, cheese in kg, milk in litres), then build recipes from them.</p>
        </div>
      )}
      {rows.length > 0 && shown.length === 0 && <p className="text-[13px]" style={muted}>No ingredients match &ldquo;{query.trim()}&rdquo;.</p>}
      {shown.length > 0 && (
        <div className="overflow-x-auto" style={card}>
          <table className="w-full text-[12.5px]">
            <thead>
              <tr style={{ color: "var(--app-text-disabled)" }}>
                {["Ingredient", "On hand", "Reorder at", "Cost per unit", "Used in", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-start text-[11px] font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid var(--app-border)", opacity: r.active ? 1 : 0.55 }}>
                  <td className="px-3 py-2.5 font-bold" style={{ color: "var(--app-text)" }}>
                    {r.name}
                    {!r.active && <span className="ms-2 text-[11px] font-semibold" style={muted}>Archived</span>}
                  </td>
                  <td className="px-3 py-2.5" style={{ color: r.low ? "var(--app-danger-strong)" : "var(--app-text-muted)", fontWeight: r.low ? 800 : 600 }}>
                    {r.onHandQty} {r.unit}
                  </td>
                  <td className="px-3 py-2.5" style={muted}>{r.reorderLevel != null ? `${r.reorderLevel} ${r.unit}` : "Not set"}</td>
                  <td className="px-3 py-2.5" style={muted}>{r.unitCost != null ? `${formatCurrency(Number(r.unitCost), currency)} / ${r.unit}` : "Hidden"}</td>
                  <td className="px-3 py-2.5" style={muted}>{r.usedIn} recipe{r.usedIn === 1 ? "" : "s"}</td>
                  <td className="px-3 py-2.5 text-end">
                    <button type="button" style={smallOutline} onClick={() => setOpenId(r.id)}>Open</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SlideDrawer open={creating} onClose={() => setCreating(false)} title="New ingredient">
        {creating && <IngredientForm onDone={() => { setCreating(false); refresh(); }} />}
      </SlideDrawer>
      <SlideDrawer open={open != null} onClose={() => setOpenId(null)} title={open?.name ?? "Ingredient"}>
        {open && <IngredientDetail key={open.id} ingredient={open} currency={currency} onChanged={refresh} />}
      </SlideDrawer>
    </>
  );
}

function IngredientForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [onHand, setOnHand] = useState("");
  const [cost, setCost] = useState("");
  const [reorder, setReorder] = useState("");
  const create = useMutation({
    mutationFn: () => createIngredient({ name: name.trim(), unit: unit.trim(), onHandQty: onHand || undefined, costPerUnit: cost || undefined, reorderLevel: reorder || undefined }),
    onSuccess: (r) => {
      toast.success(`${r.name} added.`);
      onDone();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't add the ingredient.")),
  });
  const ready = name.trim() && unit.trim();
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) create.mutate();
      }}
    >
      <label>
        <span style={fieldLabel}>Name</span>
        <input style={fieldStyle} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Cheddar" required />
      </label>
      <label>
        <span style={fieldLabel}>Unit</span>
        <input style={fieldStyle} value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={16} list="menu-units" placeholder="kg" required />
        <datalist id="menu-units">
          {["pcs", "kg", "g", "l", "ml", "portion"].map((u) => <option key={u} value={u} />)}
        </datalist>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span style={fieldLabel}>Opening stock</span>
          <input style={fieldStyle} inputMode="decimal" value={onHand} onChange={decimalChange(QTY_INPUT, setOnHand)} placeholder="0" />
        </label>
        <label>
          <span style={fieldLabel}>Reorder at</span>
          <input style={fieldStyle} inputMode="decimal" value={reorder} onChange={decimalChange(QTY_INPUT, setReorder)} placeholder="Optional" />
        </label>
      </div>
      <label>
        <span style={fieldLabel}>Cost per unit</span>
        <input style={fieldStyle} inputMode="decimal" value={cost} onChange={decimalChange(/^\d{0,8}(\.\d{0,4})?$/, setCost)} placeholder="0.00" />
      </label>
      <button type="submit" disabled={!ready || create.isPending} style={{ ...primaryBtn, opacity: !ready || create.isPending ? 0.5 : 1 }}>
        {create.isPending ? "Adding…" : "Add ingredient"}
      </button>
    </form>
  );
}

function IngredientDetail({ ingredient, currency, onChanged }: { ingredient: Ingredient; currency: string; onChanged: () => void }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<AdjustKind>("receive");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [cost, setCost] = useState("");
  const [name, setName] = useState(ingredient.name);
  const [reorder, setReorder] = useState(ingredient.reorderLevel ?? "");
  const moves = useQuery({ queryKey: ["menu-ingredient-moves", ingredient.id], queryFn: () => fetchIngredientMovements(ingredient.id) });
  const afterChange = () => {
    onChanged();
    qc.invalidateQueries({ queryKey: ["menu-ingredient-moves", ingredient.id] });
  };
  const adjust = useMutation({
    mutationFn: () => adjustIngredient(ingredient.id, { kind, qty, note: note.trim() || undefined, costPerUnit: kind === "receive" && cost ? cost : undefined }),
    onSuccess: (r) => {
      toast.success(`${r.name}: ${r.onHandQty} ${r.unit} on hand.`);
      setQty("");
      setNote("");
      setCost("");
      afterChange();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't update stock.")),
  });
  const save = useMutation({
    mutationFn: (body: Parameters<typeof updateIngredient>[1]) => updateIngredient(ingredient.id, body),
    onSuccess: () => {
      toast.success("Saved.");
      afterChange();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save.")),
  });
  const qtyLabel: Record<AdjustKind, string> = { receive: "Quantity received", waste: "Quantity wasted", adjust: "Change (use - to remove)", count: "Counted on hand" };
  const qtyOk = qty !== "" && qty !== "-" && qty !== "." && (kind === "count" || Number(qty) !== 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[12px] p-3" style={card}>
          <div style={fieldLabel}>On hand</div>
          <div className="text-[18px] font-extrabold" style={{ color: ingredient.low ? "var(--app-danger-strong)" : "var(--app-text)" }}>
            {ingredient.onHandQty} {ingredient.unit}
          </div>
        </div>
        <div className="rounded-[12px] p-3" style={card}>
          <div style={fieldLabel}>Cost per unit</div>
          <div className="text-[18px] font-extrabold" style={{ color: "var(--app-text)" }}>
            {ingredient.unitCost != null ? formatCurrency(Number(ingredient.unitCost), currency) : "Hidden"}
          </div>
        </div>
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (qtyOk) adjust.mutate();
        }}
      >
        <div className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>Update stock</div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of stock change">
          {(["receive", "waste", "count", "adjust"] as AdjustKind[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} style={{ ...smallOutline, borderColor: kind === k ? "var(--app-primary)" : "var(--app-border)", color: kind === k ? "var(--app-primary)" : "var(--app-text-muted)" }}>
              {{ receive: "Receive", waste: "Waste", count: "Count", adjust: "Adjust" }[k]}
            </button>
          ))}
        </div>
        <label>
          <span style={fieldLabel}>{qtyLabel[kind]} ({ingredient.unit})</span>
          <input style={fieldStyle} inputMode="decimal" value={qty} onChange={decimalChange(kind === "adjust" ? SIGNED_QTY_INPUT : QTY_INPUT, setQty)} />
        </label>
        {kind === "receive" && (
          <label>
            <span style={fieldLabel}>New cost per unit (optional)</span>
            <input style={fieldStyle} inputMode="decimal" value={cost} onChange={decimalChange(/^\d{0,8}(\.\d{0,4})?$/, setCost)} />
          </label>
        )}
        <label>
          <span style={fieldLabel}>Note</span>
          <input style={fieldStyle} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} placeholder={kind === "waste" ? "Spoiled, dropped…" : "Optional"} />
        </label>
        <button type="submit" disabled={!qtyOk || adjust.isPending} style={{ ...primaryBtn, opacity: !qtyOk || adjust.isPending ? 0.5 : 1 }}>
          {adjust.isPending ? "Saving…" : "Save stock change"}
        </button>
      </form>

      <div className="flex flex-col gap-3">
        <div className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>Details</div>
        <label>
          <span style={fieldLabel}>Name</span>
          <input style={fieldStyle} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </label>
        <label>
          <span style={fieldLabel}>Reorder at ({ingredient.unit})</span>
          <input style={fieldStyle} inputMode="decimal" value={reorder} onChange={decimalChange(QTY_INPUT, setReorder)} placeholder="Not set" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            style={smallOutline}
            disabled={save.isPending || !name.trim()}
            onClick={() => save.mutate({ name: name.trim(), reorderLevel: reorder === "" ? null : reorder })}
          >
            Save details
          </button>
          <button type="button" style={smallOutline} disabled={save.isPending} onClick={() => save.mutate({ active: !ingredient.active })}>
            {ingredient.active ? "Archive" : "Restore"}
          </button>
        </div>
        {ingredient.active && ingredient.usedIn > 0 && (
          <p className="m-0 text-[11.5px]" style={muted}>Archiving keeps it in {ingredient.usedIn} recipe{ingredient.usedIn === 1 ? "" : "s"}; sales still take it out of stock.</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>Stock history</div>
        {moves.isLoading && <p className="text-[12.5px]" style={muted}>Loading…</p>}
        {moves.data?.length === 0 && <p className="text-[12.5px]" style={muted}>No stock changes yet.</p>}
        {moves.data?.map((m) => (
          <div key={m.id} className="flex items-center gap-2 text-[12.5px]" style={{ borderBottom: "1px solid var(--app-border)", padding: "7px 0" }}>
            <span className="font-bold" style={{ color: "var(--app-text)", minWidth: 76 }}>{MOVE_LABEL[m.kind] ?? m.kind}</span>
            <span style={{ color: m.qty.startsWith("-") ? "var(--app-danger-strong)" : "var(--app-success-text)", fontWeight: 700 }}>
              {m.qty.startsWith("-") ? m.qty : `+${m.qty}`} {ingredient.unit}
            </span>
            <span className="flex-1 truncate" style={muted}>{m.orderNo != null ? `Order #${m.orderNo}` : (m.note ?? "")}</span>
            <span style={muted}>{formatDate(m.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Recipes & options ───────────────────────────────────────────────────────

function RecipesTab() {
  const { query: search } = useInventorySearch();
  const [openId, setOpenId] = useState<string | null>(null);
  const products = useQuery({ queryKey: ["products", "active"], queryFn: () => fetchProducts({ active: true }) });
  const summary = useQuery({ queryKey: ["menu-summary"], queryFn: fetchMenuSummary });
  const byProduct = useMemo(() => new Map((summary.data ?? []).map((s) => [s.productId, s])), [summary.data]);
  const list = (products.data ?? [])
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(byProduct.has(b.id)) - Number(byProduct.has(a.id)) || a.name.localeCompare(b.name));
  const open = (products.data ?? []).find((p) => p.id === openId) ?? null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <div>
          <div className="text-[15px] font-extrabold" style={{ color: "var(--app-text)" }}>Recipes &amp; options</div>
          <div className="text-[12px]" style={muted}>
            An item with a recipe sells from its ingredients instead of its own stock count. Options can change the price and the ingredients used.
          </div>
        </div>
      </div>
      {products.isLoading && <p className="text-[13px]" style={muted}>Loading…</p>}
      {products.isError && <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>Couldn&apos;t load products.</p>}
      {!products.isLoading && list.length === 0 && <p className="text-[13px]" style={muted}>No items match.</p>}
      {list.length > 0 && (
        <div style={card}>
          {list.map((p) => {
            const s = byProduct.get(p.id);
            return (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-center gap-3 px-3.5 py-3 text-start" style={{ borderBottom: "1px solid var(--app-border)", background: "none" }}>
                <span className="flex-1 text-[13px] font-bold" style={{ color: "var(--app-text)" }}>{p.name}</span>
                <span className="text-[11.5px]" style={muted}>
                  {s ? [s.recipeLines ? `${s.recipeLines} ingredient${s.recipeLines === 1 ? "" : "s"}` : null, s.optionGroups ? `${s.optionGroups} option group${s.optionGroups === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ") : "No recipe"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <SlideDrawer open={open != null} onClose={() => setOpenId(null)} title={open ? open.name : "Item"}>
        {open && <ProductMenuEditor key={open.id} productId={open.id} />}
      </SlideDrawer>
    </>
  );
}

type RecipeDraft = { key: number; ingredientId: string; qty: string };
type OptionDraft = { key: number; id?: string; name: string; priceDelta: string; active: boolean; ingredients: Array<{ key: number; ingredientId: string; qtyDelta: string }> };
type GroupDraft = { key: number; id?: string; name: string; minSelect: number; maxSelect: number; modifiers: OptionDraft[] };
let draftKey = 0;
const nextKey = () => ++draftKey;

function ProductMenuEditor({ productId }: { productId: string }) {
  const session = useSession();
  const currency = session.business.currency;
  const qc = useQueryClient();
  const ingredients = useQuery({ queryKey: ["menu-ingredients", true], queryFn: () => fetchIngredients(true) });
  const recipe = useQuery({ queryKey: ["menu-recipe", productId], queryFn: () => fetchRecipe(productId) });
  const groups = useQuery({ queryKey: ["menu-modifiers", productId], queryFn: () => fetchModifierGroups(productId) });
  const [lines, setLines] = useState<RecipeDraft[] | null>(null);
  const [gDraft, setGDraft] = useState<GroupDraft[] | null>(null);

  const initialLines = useMemo<RecipeDraft[]>(
    () => (recipe.data?.lines ?? []).map((l) => ({ key: nextKey(), ingredientId: l.ingredientId, qty: l.qty })),
    [recipe.data],
  );
  const initialGroups = useMemo<GroupDraft[]>(
    () =>
      (groups.data?.groups ?? []).map((g) => ({
        key: nextKey(),
        id: g.id,
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        modifiers: g.modifiers.map((m) => ({ key: nextKey(), id: m.id, name: m.name, priceDelta: m.priceDelta, active: m.active, ingredients: m.ingredients.map((i) => ({ key: nextKey(), ingredientId: i.ingredientId, qtyDelta: i.qtyDelta })) })),
      })),
    [groups.data],
  );
  const recipeLines = lines ?? initialLines;
  const groupDrafts = gDraft ?? initialGroups;
  const ingList = ingredients.data ?? [];
  const unitOf = (id: string) => ingList.find((i) => i.id === id)?.unit ?? "";

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["menu-summary"] });
    qc.invalidateQueries({ queryKey: ["menu-ingredients"] });
    qc.invalidateQueries({ queryKey: ["menu-pos-config"] });
  };
  const saveR = useMutation({
    mutationFn: () => saveRecipe(productId, recipeLines.filter((l) => l.ingredientId).map((l) => ({ ingredientId: l.ingredientId, qty: l.qty }))),
    onSuccess: (r) => {
      qc.setQueryData(["menu-recipe", productId], r);
      setLines(null);
      refresh();
      toast.success(r.lines.length ? "Recipe saved. Sales of this item now use these ingredients." : "Recipe removed. This item sells from its own stock again.");
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the recipe.")),
  });
  const saveG = useMutation({
    mutationFn: () =>
      saveModifierGroups(
        productId,
        groupDrafts.map<ModifierGroupInput>((g) => ({
          id: g.id,
          name: g.name.trim(),
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          modifiers: g.modifiers.map((m) => ({
            id: m.id,
            name: m.name.trim(),
            priceDelta: m.priceDelta || "0",
            active: m.active,
            ingredients: m.ingredients.filter((i) => i.ingredientId && i.qtyDelta && i.qtyDelta !== "-").map((i) => ({ ingredientId: i.ingredientId, qtyDelta: i.qtyDelta })),
          })),
        })),
      ),
    onSuccess: (r) => {
      qc.setQueryData(["menu-modifiers", productId], r);
      setGDraft(null);
      refresh();
      toast.success("Options saved.");
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the options.")),
  });

  const recipeValid = recipeLines.every((l) => !l.ingredientId || (l.qty && Number(l.qty) > 0));
  const groupsValid = groupDrafts.every((g) => g.name.trim() && g.modifiers.every((m) => m.name.trim()));
  const editG = (fn: (gs: GroupDraft[]) => GroupDraft[]) => setGDraft(fn(groupDrafts));

  if (recipe.isLoading || groups.isLoading) return <p className="text-[13px]" style={muted}>Loading…</p>;
  if (recipe.isError || groups.isError) return <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>Couldn&apos;t load this item.</p>;

  const ingredientSelect = (value: string, onChange: (v: string) => void, label: string) => (
    <select aria-label={label} style={{ ...fieldStyle, minHeight: 40, padding: 8 }} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose ingredient…</option>
      {ingList.map((i) => (
        <option key={i.id} value={i.id} disabled={!i.active && i.id !== value}>
          {i.name} ({i.unit}){i.active ? "" : " · archived"}
        </option>
      ))}
    </select>
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>Recipe (one portion)</div>
          {recipe.data?.cost != null && (
            <span className="ms-auto text-[11.5px] font-bold" style={muted}>
              Ingredient cost {formatCurrency(Number(recipe.data.cost), currency)} · sells for {formatCurrency(Number(recipe.data.sellingPrice), currency)}
            </span>
          )}
        </div>
        {ingList.length === 0 && <p className="m-0 text-[12.5px]" style={muted}>Add ingredients on the Ingredients tab first.</p>}
        {recipeLines.map((l, idx) => (
          <div key={l.key} className="flex items-center gap-2">
            <div className="flex-1">{ingredientSelect(l.ingredientId, (v) => setLines(recipeLines.map((x, i) => (i === idx ? { ...x, ingredientId: v } : x))), `Ingredient ${idx + 1}`)}</div>
            <input aria-label={`Quantity ${idx + 1}`} style={{ ...fieldStyle, width: 110, minHeight: 40, padding: 8 }} inputMode="decimal" value={l.qty} onChange={decimalChange(QTY_INPUT, (v) => setLines(recipeLines.map((x, i) => (i === idx ? { ...x, qty: v } : x))))} placeholder="Qty" />
            <span className="w-10 text-[11.5px]" style={muted}>{unitOf(l.ingredientId)}</span>
            <button type="button" aria-label="Remove ingredient" style={{ ...smallOutline, padding: 8 }} onClick={() => setLines(recipeLines.filter((_, i) => i !== idx))}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" style={smallOutline} onClick={() => setLines([...recipeLines, { key: nextKey(), ingredientId: "", qty: "" }])} disabled={ingList.length === 0}>
            + Add ingredient
          </button>
          <button type="button" style={{ ...primaryBtn, minHeight: 40, padding: "8px 14px", opacity: lines == null || !recipeValid || saveR.isPending ? 0.5 : 1 }} disabled={lines == null || !recipeValid || saveR.isPending} onClick={() => saveR.mutate()}>
            {saveR.isPending ? "Saving…" : "Save recipe"}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>Options</div>
        <p className="m-0 text-[11.5px]" style={muted}>For example Size (pick 1: Regular, Large +1.50) or Extras (optional: Extra cheese +0.60 uses 0.025 kg cheese; No onion uses -0.02 kg onion).</p>
        {groupDrafts.map((g, gi) => (
          <div key={g.key} className="flex flex-col gap-2.5 rounded-[12px] p-3" style={card}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex-1" style={{ minWidth: 140 }}>
                <span style={fieldLabel}>Group name</span>
                <input style={{ ...fieldStyle, minHeight: 40, padding: 8 }} value={g.name} maxLength={80} onChange={(e) => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, name: e.target.value } : x)))} placeholder="Size" />
              </label>
              <label>
                <span style={fieldLabel}>At least</span>
                <input type="number" min={0} max={20} style={{ ...fieldStyle, width: 72, minHeight: 40, padding: 8 }} value={g.minSelect} onChange={(e) => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, minSelect: Math.max(0, Math.min(20, Number(e.target.value) || 0)) } : x)))} />
              </label>
              <label>
                <span style={fieldLabel}>At most (0 = any)</span>
                <input type="number" min={0} max={20} style={{ ...fieldStyle, width: 72, minHeight: 40, padding: 8 }} value={g.maxSelect} onChange={(e) => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, maxSelect: Math.max(0, Math.min(20, Number(e.target.value) || 0)) } : x)))} />
              </label>
              <button type="button" aria-label="Remove group" style={{ ...smallOutline, padding: 8 }} onClick={() => editG((gs) => gs.filter((_, i) => i !== gi))}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="text-[11px] font-bold" style={muted}>{groupRule(g)}</div>
            {g.modifiers.map((m, mi) => {
              const setM = (patch: Partial<OptionDraft>) => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, modifiers: x.modifiers.map((y, j) => (j === mi ? { ...y, ...patch } : y)) } : x)));
              return (
                <div key={m.key} className="flex flex-col gap-2 rounded-[10px] p-2.5" style={{ background: "var(--app-surface-2)" }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <input aria-label="Option name" style={{ ...fieldStyle, flex: 1, minWidth: 120, minHeight: 38, padding: 8 }} value={m.name} maxLength={80} onChange={(e) => setM({ name: e.target.value })} placeholder="Large" />
                    <input aria-label="Price change" style={{ ...fieldStyle, width: 96, minHeight: 38, padding: 8 }} inputMode="decimal" value={m.priceDelta} onChange={decimalChange(SIGNED_MONEY_INPUT, (v) => setM({ priceDelta: v }))} placeholder="+0.00" />
                    <label className="flex items-center gap-1 text-[11.5px] font-semibold" style={{ color: "var(--app-text-muted)" }}>
                      <input type="checkbox" checked={m.active} onChange={(e) => setM({ active: e.target.checked })} /> Available
                    </label>
                    <button type="button" aria-label="Remove option" style={{ ...smallOutline, padding: 7, minHeight: 36 }} onClick={() => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, modifiers: x.modifiers.filter((_, j) => j !== mi) } : x)))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  {m.ingredients.map((ing, ii) => (
                    <div key={ing.key} className="flex items-center gap-2 ps-3">
                      <div className="flex-1">{ingredientSelect(ing.ingredientId, (v) => setM({ ingredients: m.ingredients.map((z, k) => (k === ii ? { ...z, ingredientId: v } : z)) }), "Ingredient this option changes")}</div>
                      <input aria-label="Ingredient change" style={{ ...fieldStyle, width: 96, minHeight: 38, padding: 8 }} inputMode="decimal" value={ing.qtyDelta} onChange={decimalChange(SIGNED_QTY_INPUT, (v) => setM({ ingredients: m.ingredients.map((z, k) => (k === ii ? { ...z, qtyDelta: v } : z)) }))} placeholder="+/- qty" />
                      <span className="w-8 text-[11px]" style={muted}>{unitOf(ing.ingredientId)}</span>
                      <button type="button" aria-label="Remove ingredient change" style={{ ...smallOutline, padding: 7, minHeight: 36 }} onClick={() => setM({ ingredients: m.ingredients.filter((_, k) => k !== ii) })}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="self-start text-[11.5px] font-bold" style={{ color: "var(--app-primary)", background: "none", border: 0 }} onClick={() => setM({ ingredients: [...m.ingredients, { key: nextKey(), ingredientId: "", qtyDelta: "" }] })} disabled={ingList.length === 0}>
                    + Ingredient change
                  </button>
                </div>
              );
            })}
            <button type="button" className="self-start" style={smallOutline} onClick={() => editG((gs) => gs.map((x, i) => (i === gi ? { ...x, modifiers: [...x.modifiers, { key: nextKey(), name: "", priceDelta: "0", active: true, ingredients: [] }] } : x)))}>
              + Add option
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" style={smallOutline} onClick={() => editG((gs) => [...gs, { key: nextKey(), name: "", minSelect: 0, maxSelect: 1, modifiers: [] }])}>
            + Add option group
          </button>
          <button type="button" style={{ ...primaryBtn, minHeight: 40, padding: "8px 14px", opacity: gDraft == null || !groupsValid || saveG.isPending ? 0.5 : 1 }} disabled={gDraft == null || !groupsValid || saveG.isPending} onClick={() => saveG.mutate()}>
            {saveG.isPending ? "Saving…" : "Save options"}
          </button>
        </div>
      </section>
    </div>
  );
}
