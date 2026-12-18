export type ProductKind = "product" | "service";

export interface ProductVariation {
  name: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  categoryId?: string;
  kind: ProductKind;
  sku?: string;
  price: number;
  costPrice: number;
  stockOnHand?: number;
  lowStockThreshold?: number;
  /** Unit tracked in Product.stockQty, such as bottle or each. */
  stockUnitLabel?: string | null;
  /** Supplier-facing purchase unit; purchasePackSize is stock units per purchase unit. */
  purchaseUnitLabel?: string | null;
  purchasePackSize?: number | null;
  /** Product-wide floor in canonical stock units, not supplier-specific MOQ. */
  minimumReorderQty?: number | null;
  durationMinutes?: number;
  variations: ProductVariation[];
  active: boolean;
  photoUrl?: string | null;
  /** Services, formal fields (UPD-BE-087) — only meaningful for kind: "service". */
  eligibleStaffIds?: string[];
  bufferBeforeMin?: number;
  bufferAfterMin?: number;
  depositRequired?: boolean;
  depositAmount?: number;
}

export const PRODUCT_CATEGORIES = [
  "Hair",
  "Skin",
  "Nails",
  "Retail",
  "Color",
] as const;

export function marginPercent(price: number, cost: number): number {
  if (price <= 0) return 0;
  return ((price - cost) / price) * 100;
}
