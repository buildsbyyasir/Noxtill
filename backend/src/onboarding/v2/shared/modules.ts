export type PlanTier = 'starter' | 'growth' | 'scale';

export type ModuleCategory =
  | 'Commerce & POS'
  | 'Bookings & Operations'
  | 'Customers & Marketing'
  | 'Finance & Inventory'
  | 'Team & Delivery'
  | 'Automation & AI';

export interface NoxtillModuleDef {
  id: string;
  name: string;
  category: ModuleCategory;
  description: string;
  minPlan: PlanTier;
  requires: string[];
  requiresConnection?: boolean;
  connectionLabel?: string;
}

export interface SystemModuleDef {
  id: string;
  name: string;
  description: string;
}

export const DEFAULT_SYSTEM_MODULES: SystemModuleDef[] = [
  {
    id: 'sys.dashboard',
    name: 'Dashboard',
    description: 'Workspace overview, metrics, and quick actions.',
  },
  {
    id: 'sys.settings',
    name: 'Workspace Settings',
    description: 'Business profile, regional preferences, and modules.',
  },
  {
    id: 'sys.users',
    name: 'User Management',
    description: 'Manage staff seats and active workspace members.',
  },
  {
    id: 'sys.roles',
    name: 'Roles & Permissions',
    description: 'Role-based access control across branches and tools.',
  },
  {
    id: 'sys.notifications',
    name: 'Notifications',
    description: 'Operational alerts and workspace activity.',
  },
  {
    id: 'sys.integrations',
    name: 'Integrations',
    description: 'External channel and payment connections.',
  },
  {
    id: 'sys.support',
    name: 'Help & Support',
    description: 'Guides, account assistance, and documentation.',
  },
  {
    id: 'sys.billing',
    name: 'Billing & Subscription',
    description: 'Trial credits, plans, and payment settings.',
  },
];

export const NOXTILL_MODULE_REGISTRY: NoxtillModuleDef[] = [
  {
    id: 'mod.crm',
    name: 'Customer Directory / CRM',
    category: 'Customers & Marketing',
    description:
      'Centralized profiles, visit history, notes, and contact preferences.',
    minPlan: 'starter',
    requires: [],
  },
  {
    id: 'mod.catalogue',
    name: 'Product & Service Catalogue',
    category: 'Commerce & POS',
    description:
      'Structured list of items, treatments, menu items, or billable services.',
    minPlan: 'starter',
    requires: [],
  },
  {
    id: 'mod.bookings',
    name: 'Bookings & Appointments',
    category: 'Bookings & Operations',
    description:
      'Calendar scheduling, time slots, reminders, and walk-in queues.',
    minPlan: 'starter',
    requires: ['mod.crm', 'mod.catalogue'],
  },
  {
    id: 'mod.pos',
    name: 'Point of Sale & Checkout',
    category: 'Commerce & POS',
    description:
      'Fast counter billing, split payments, receipts, and daily register close.',
    minPlan: 'starter',
    requires: ['mod.catalogue'],
  },
  {
    id: 'mod.orders',
    name: 'Order Management',
    category: 'Commerce & POS',
    description:
      'Track active orders from intake to preparation, fulfillment, and completion.',
    minPlan: 'starter',
    requires: ['mod.catalogue'],
  },
  {
    id: 'mod.inventory',
    name: 'Inventory & Stock',
    category: 'Finance & Inventory',
    description:
      'Real-time stock levels, low-stock alerts, SKUs, and stock adjustments.',
    minPlan: 'starter',
    requires: ['mod.catalogue'],
  },
  {
    id: 'mod.invoicing',
    name: 'Invoicing & Finance',
    category: 'Finance & Inventory',
    description:
      'Professional invoices, tax calculations, payment tracking, and expenses.',
    minPlan: 'starter',
    requires: ['mod.crm'],
  },
  {
    id: 'mod.sales_history',
    name: 'Sales History',
    category: 'Commerce & POS',
    description:
      'Searchable ledger of completed sales, refunds, and payment methods.',
    minPlan: 'starter',
    requires: ['mod.pos'],
  },
  {
    id: 'mod.team',
    name: 'Team Management',
    category: 'Team & Delivery',
    description:
      'Staff profiles, shift scheduling, commission rules, and branch assignments.',
    minPlan: 'starter',
    requires: [],
  },
  {
    id: 'mod.reports',
    name: 'Reports',
    category: 'Finance & Inventory',
    description:
      'Standard revenue, tax, and operational performance summaries.',
    minPlan: 'starter',
    requires: [],
  },
  {
    id: 'mod.profit_analytics',
    name: 'Profit & Analytics',
    category: 'Finance & Inventory',
    description:
      'Gross margin, product profitability, and trend breakdown across periods.',
    minPlan: 'growth',
    requires: ['mod.invoicing'],
  },
  {
    id: 'mod.procurement',
    name: 'Procurement & Supplier Management',
    category: 'Finance & Inventory',
    description: 'Purchase orders, vendor directory, and restock receiving.',
    minPlan: 'growth',
    requires: ['mod.inventory'],
  },
  {
    id: 'mod.credit_khata',
    name: 'Credit Ledger',
    category: 'Finance & Inventory',
    description:
      'Customer and trade buyer credit balances, due dates, and ledger settlements.',
    minPlan: 'starter',
    requires: ['mod.crm', 'mod.invoicing'],
  },
  {
    id: 'mod.delivery',
    name: 'Delivery & Dispatch',
    category: 'Team & Delivery',
    description:
      'Driver assignment, delivery statuses, zones, and proof of drop-off.',
    minPlan: 'growth',
    requires: ['mod.orders'],
  },
  {
    id: 'mod.field_service',
    name: 'Field Service & Job Cards',
    category: 'Bookings & Operations',
    description:
      'On-site work orders, technician dispatch, parts used, and job sign-off.',
    minPlan: 'growth',
    requires: ['mod.crm', 'mod.team'],
  },
  {
    id: 'mod.projects',
    name: 'Projects & Retainers',
    category: 'Bookings & Operations',
    description:
      'Milestones, deliverables, time tracking, and recurring client engagements.',
    minPlan: 'growth',
    requires: ['mod.crm', 'mod.invoicing'],
  },
  {
    id: 'mod.online_store',
    name: 'Online Storefront',
    category: 'Commerce & POS',
    description:
      'Web catalog with live inventory sync and online order capture.',
    minPlan: 'growth',
    requires: ['mod.catalogue', 'mod.orders'],
    requiresConnection: true,
    connectionLabel: 'Store domain & payment gateway',
  },
  {
    id: 'mod.discounts',
    name: 'Discounts & Promotions',
    category: 'Customers & Marketing',
    description: 'Promo codes, seasonal price rules, and bundle offers.',
    minPlan: 'growth',
    requires: ['mod.catalogue'],
  },
  {
    id: 'mod.loyalty',
    name: 'Loyalty & Memberships',
    category: 'Customers & Marketing',
    description: 'Points, recurring membership passes, and package credits.',
    minPlan: 'growth',
    requires: ['mod.crm'],
  },
  {
    id: 'mod.whatsapp',
    name: 'WhatsApp Business Messaging',
    category: 'Customers & Marketing',
    description:
      'Order updates, appointment reminders, and two-way customer inbox.',
    minPlan: 'growth',
    requires: ['mod.crm'],
    requiresConnection: true,
    connectionLabel: 'WhatsApp Business API',
  },
  {
    id: 'mod.marketing',
    name: 'Marketing Automation',
    category: 'Customers & Marketing',
    description:
      'Segmented customer campaigns, win-back sequences, and follow-ups.',
    minPlan: 'growth',
    requires: ['mod.crm'],
  },
  {
    id: 'mod.reviews',
    name: 'Reviews & Reputation',
    category: 'Customers & Marketing',
    description: 'Post-visit feedback requests and review response workflows.',
    minPlan: 'growth',
    requires: ['mod.crm'],
  },
  {
    id: 'mod.photo_digitizer',
    name: 'Photo Record Digitizer',
    category: 'Automation & AI',
    description:
      'Scan paper invoices, menus, price lists, and stock sheets into structured records.',
    minPlan: 'starter',
    requires: [],
  },
  {
    id: 'mod.workflows',
    name: 'Workflow Automation',
    category: 'Automation & AI',
    description:
      'Rule-based triggers for alerts, follow-ups, and routine admin tasks.',
    minPlan: 'growth',
    requires: [],
  },
  {
    id: 'mod.bi',
    name: 'Business Intelligence',
    category: 'Automation & AI',
    description:
      'Multi-branch executive dashboards, forecasting, and cohort metrics.',
    minPlan: 'scale',
    requires: ['mod.reports'],
  },
  {
    id: 'mod.multi_branch',
    name: 'Multi-Branch Control',
    category: 'Team & Delivery',
    description:
      'Cross-location stock transfers, centralized pricing, and branch permissions.',
    minPlan: 'scale',
    requires: ['mod.team'],
  },
];

export const MODULE_MAP = new Map(
  NOXTILL_MODULE_REGISTRY.map((m) => [m.id, m]),
);

export function getModuleById(id: string): NoxtillModuleDef | undefined {
  return MODULE_MAP.get(id);
}

/**
 * Returns the full transitive set of required dependencies needed to enable moduleId
 * given currentlyEnabledIds.
 */
export function getMissingDependenciesForEnable(
  currentlyEnabledIds: string[],
  moduleId: string,
): NoxtillModuleDef[] {
  const currentSet = new Set(currentlyEnabledIds);
  const missing: NoxtillModuleDef[] = [];
  const visited = new Set<string>();

  function visit(id: string) {
    const mod = MODULE_MAP.get(id);
    if (!mod) return;
    for (const depId of mod.requires) {
      if (!visited.has(depId)) {
        visited.add(depId);
        visit(depId);
        if (!currentSet.has(depId)) {
          const depMod = MODULE_MAP.get(depId);
          if (depMod) missing.push(depMod);
        }
      }
    }
  }

  visit(moduleId);
  return missing;
}

/**
 * Returns any currently enabled modules that depend on moduleId.
 */
export function getDependentModulesForDisable(
  currentlyEnabledIds: string[],
  moduleId: string,
): NoxtillModuleDef[] {
  const currentSet = new Set(currentlyEnabledIds);
  return NOXTILL_MODULE_REGISTRY.filter(
    (m) =>
      currentSet.has(m.id) &&
      m.id !== moduleId &&
      m.requires.includes(moduleId),
  );
}
