import { apiFetch } from "./api-client";

/** LEDGER recipes, ingredients and menu options. Quantities and amounts are exact decimal strings. */
export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  onHandQty: string;
  /** Hidden by the server from roles that can't see cost. */
  unitCost?: string;
  reorderLevel: string | null;
  low: boolean;
  active: boolean;
  usedIn: number;
}

export type AdjustKind = "receive" | "waste" | "adjust" | "count";

export interface IngredientMovement {
  id: string;
  kind: "sale" | AdjustKind;
  qty: string;
  orderId: string | null;
  orderNo: number | null;
  note: string | null;
  createdAt: string;
}

export interface Recipe {
  productId: string;
  productName: string;
  sellingPrice: string;
  lines: Array<{ ingredientId: string; name: string; unit: string; qty: string; unitCost?: string; active: boolean }>;
  /** Ingredient cost of one portion; hidden from roles that can't see cost. */
  cost?: string;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: string;
  active: boolean;
  ingredients: Array<{ ingredientId: string; name: string; unit: string; qtyDelta: string }>;
}

export interface ModifierGroup {
  id: string;
  productId: string;
  name: string;
  minSelect: number;
  /** 0 means no upper limit. */
  maxSelect: number;
  modifiers: ModifierOption[];
}

export interface PosMenuConfig {
  products: Record<string, { hasRecipe: boolean; groups: ModifierGroup[] }>;
}

export const QTY_INPUT = /^\d{0,10}(\.\d{0,3})?$/;
export const SIGNED_QTY_INPUT = /^-?\d{0,10}(\.\d{0,3})?$/;
export const SIGNED_MONEY_INPUT = /^-?\d{0,9}(\.\d{0,2})?$/;

const j = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const fetchIngredients = (includeInactive = false) =>
  apiFetch<Ingredient[]>(`/menu/ingredients${includeInactive ? "?includeInactive=true" : ""}`);
export const createIngredient = (body: { name: string; unit: string; costPerUnit?: string; reorderLevel?: string; onHandQty?: string }) =>
  apiFetch<Ingredient>("/menu/ingredients", { method: "POST", ...j(body) });
export const updateIngredient = (id: string, body: { name?: string; unit?: string; costPerUnit?: string; reorderLevel?: string | null; active?: boolean }) =>
  apiFetch<Ingredient>(`/menu/ingredients/${id}`, { method: "PATCH", ...j(body) });
export const adjustIngredient = (id: string, body: { kind: AdjustKind; qty: string; note?: string; costPerUnit?: string }) =>
  apiFetch<Ingredient>(`/menu/ingredients/${id}/adjust`, { method: "POST", ...j(body) });
export const fetchIngredientMovements = (id: string) => apiFetch<IngredientMovement[]>(`/menu/ingredients/${id}/movements`);

export const fetchMenuSummary = () => apiFetch<Array<{ productId: string; recipeLines: number; optionGroups: number }>>("/menu/summary");
export const fetchPosMenuConfig = () => apiFetch<PosMenuConfig>("/menu/pos-config");

export const fetchRecipe = (productId: string) => apiFetch<Recipe>(`/menu/products/${productId}/recipe`);
export const saveRecipe = (productId: string, lines: Array<{ ingredientId: string; qty: string }>) =>
  apiFetch<Recipe>(`/menu/products/${productId}/recipe`, { method: "PUT", ...j({ lines }) });

export const fetchModifierGroups = (productId: string) => apiFetch<{ productId: string; groups: ModifierGroup[] }>(`/menu/products/${productId}/modifiers`);
export type ModifierGroupInput = {
  id?: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  modifiers: Array<{ id?: string; name: string; priceDelta: string; active?: boolean; ingredients?: Array<{ ingredientId: string; qtyDelta: string }> }>;
};
export const saveModifierGroups = (productId: string, groups: ModifierGroupInput[]) =>
  apiFetch<{ productId: string; groups: ModifierGroup[] }>(`/menu/products/${productId}/modifiers`, { method: "PUT", ...j({ groups }) });

const HUNDRED = BigInt(100);
const ZERO = BigInt(0);

/** Exact sum of decimal strings with 2 places, done in integer cents (no float drift). */
export function addMoney(base: string, deltas: string[]): string {
  const cents = (v: string) => {
    const neg = v.trim().startsWith("-");
    const [w, f = ""] = v.replace("-", "").split(".");
    const c = BigInt(w || "0") * HUNDRED + BigInt((f + "00").slice(0, 2));
    return neg ? -c : c;
  };
  let total = cents(base);
  for (const d of deltas) total += cents(d);
  if (total < ZERO) total = ZERO;
  const whole = total / HUNDRED;
  const frac = (total % HUNDRED).toString().padStart(2, "0");
  return `${whole}.${frac}`;
}

export function groupRule(g: Pick<ModifierGroup, "minSelect" | "maxSelect">): string {
  if (g.minSelect === 1 && g.maxSelect === 1) return "Pick 1";
  if (g.minSelect === 0 && g.maxSelect === 0) return "Optional, any number";
  if (g.minSelect === 0) return `Optional, up to ${g.maxSelect}`;
  if (g.maxSelect === 0) return `Pick at least ${g.minSelect}`;
  if (g.minSelect === g.maxSelect) return `Pick ${g.minSelect}`;
  return `Pick ${g.minSelect} to ${g.maxSelect}`;
}

/** Same checks the server makes, so the till can explain before sending. Returns an error or null. */
export function checkSelection(groups: ModifierGroup[], chosen: string[]): string | null {
  for (const g of groups) {
    const n = g.modifiers.filter((m) => chosen.includes(m.id)).length;
    if (n < g.minSelect) return g.minSelect === 1 ? `Choose a ${g.name} option` : `Choose at least ${g.minSelect} ${g.name} options`;
    if (g.maxSelect > 0 && n > g.maxSelect) return `Choose at most ${g.maxSelect} ${g.name} option${g.maxSelect === 1 ? "" : "s"}`;
  }
  return null;
}
