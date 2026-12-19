/**
 * Maps each module in the onboarding registry (`shared/modules.ts`) to the real sidebar keys
 * (`frontend/src/lib/nav-items.ts`) it switches on. `Business.enabledModules` stores those keys, so
 * a module only appears in the owner's sidebar if this map points at something that actually exists.
 * Modules with no dedicated screen map to the closest real module and say so in `onboarding-v2`'s
 * disclosures, never to a key that does not exist.
 */
export const MODULE_NAV_KEYS: Record<string, string[]> = {
  'mod.crm': ['customers'],
  'mod.catalogue': ['products'],
  'mod.bookings': ['bookings'],
  'mod.pos': ['sales'],
  'mod.orders': ['orders'],
  'mod.inventory': ['inventory'],
  'mod.invoicing': ['finance', 'payments'],
  'mod.sales_history': ['sales'],
  'mod.team': ['staff'],
  'mod.reports': ['reports'],
  'mod.profit_analytics': ['profit'],
  'mod.procurement': ['procurement'],
  'mod.credit_khata': ['credit'],
  'mod.delivery': ['deliveries'],
  'mod.field_service': ['field-service'],
  'mod.projects': ['projects'],
  'mod.online_store': ['website'],
  'mod.discounts': ['marketing'],
  'mod.loyalty': ['marketing'],
  'mod.whatsapp': ['unified-inbox'],
  'mod.marketing': ['marketing', 'social'],
  'mod.reviews': ['reviews', 'listings'],
  'mod.photo_digitizer': ['digitizer'],
  'mod.workflows': ['integrations'],
  'mod.bi': ['business-intelligence'],
  'mod.multi_branch': ['branches'],
};

export const ALWAYS_ON_NAV_KEYS = ['dashboard', 'settings'];

/** Sidebar keys that exist in the app — anything else is dropped before it is stored. */
export const REAL_NAV_KEYS = new Set<string>([
  'dashboard',
  'sales',
  'orders',
  'products',
  'bookings',
  'credit',
  'customers',
  'customer-portal',
  'reviews',
  'marketing',
  'autonomous-commerce',
  'website',
  'profit',
  'payments',
  'assets-maintenance',
  'field-service',
  'contracts',
  'people',
  'finance',
  'staff',
  'branches',
  'inventory',
  'procurement',
  'ai-assistant',
  'reports',
  'social',
  'advertising',
  'listings',
  'competitive',
  'receptionist',
  'digitizer',
  'deliveries',
  'integrations',
  'unified-inbox',
  'projects',
  'helpdesk',
  'business-intelligence',
  'business-brain',
  'opportunity-radar',
  'business-simulator',
  'forecasting',
  'diagnosis-center',
  'digital-twin',
  'intelligence-settings',
  'settings',
]);

export function navKeysForModules(moduleIds: string[]): string[] {
  const keys = new Set<string>(ALWAYS_ON_NAV_KEYS);
  for (const id of moduleIds) {
    for (const k of MODULE_NAV_KEYS[id] ?? []) {
      if (REAL_NAV_KEYS.has(k)) keys.add(k);
    }
  }
  return [...keys];
}
