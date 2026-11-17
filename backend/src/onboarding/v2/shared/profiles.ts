import { getModuleById } from './modules';

export interface TerminologyMap {
  customers: string;
  customerSingular: string;
  bookings: string;
  bookingSingular: string;
  products: string;
  services: string;
  staff: string;
  locations: string;
  projects: string;
}

export interface OperationsQuestion {
  id: string;
  prompt: string;
  helperText?: string;
  options: { value: string; label: string }[];
  /** Keywords in business description/website that already answer this question */
  skipIfMatchesAny?: RegExp[];
  /** Modules enabled if user chooses 'yes' or specific option */
  enableModulesByAnswer?: Record<string, string[]>;
}

export interface SampleSeedItem {
  recordType: 'service' | 'product' | 'customer';
  name: string;
  categoryLabel: string;
  price: number;
  unit?: string;
}

export interface InitialTaskTemplate {
  id: string;
  title: string;
  description: string;
  targetSection:
    | 'catalogue'
    | 'settings'
    | 'bookings'
    | 'pos'
    | 'inventory'
    | 'orders'
    | 'projects'
    | 'crm';
}

export interface BaseProfile {
  categoryId: string;
  terminology: TerminologyMap;
  coreModules: string[];
  suggestedModules: { moduleId: string; reason: string }[];
  excludedModules: string[];
  questions: OperationsQuestion[];
  sampleSeeds: SampleSeedItem[];
  initialTasks: [InitialTaskTemplate, InitialTaskTemplate, InitialTaskTemplate];
  defaultNotes: string;
}

export interface SubcategoryDelta {
  subcategoryId: string;
  terminologyOverride?: Partial<TerminologyMap>;
  addCoreModules?: string[];
  removeCoreModules?: string[];
  addSuggestedModules?: { moduleId: string; reason: string }[];
  questionsOverride?: OperationsQuestion[];
  sampleSeedsOverride?: SampleSeedItem[];
  initialTasksOverride?: [
    InitialTaskTemplate,
    InitialTaskTemplate,
    InitialTaskTemplate,
  ];
}

export const BASE_PROFILES: Record<string, BaseProfile> = {
  salons_beauty: {
    categoryId: 'salons_beauty',
    terminology: {
      customers: 'Clients',
      customerSingular: 'Client',
      bookings: 'Bookings',
      bookingSingular: 'Booking',
      products: 'Retail Products',
      services: 'Services',
      staff: 'Stylists',
      locations: 'Salons',
      projects: 'Packages',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.pos',
      'mod.sales_history',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.inventory',
        reason: 'Track hair care, cosmetics, and retail stock.',
      },
      {
        moduleId: 'mod.loyalty',
        reason: 'Reward repeat visits and sell session packages.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Send automated appointment reminders.',
      },
      {
        moduleId: 'mod.reviews',
        reason: 'Collect client ratings after each visit.',
      },
    ],
    excludedModules: ['mod.field_service', 'mod.credit_khata'],
    questions: [
      {
        id: 'sells_retail_products',
        prompt: 'Do you sell retail beauty products alongside appointments?',
        options: [
          { value: 'yes', label: 'Yes, we sell retail products' },
          { value: 'no', label: 'No, services only' },
        ],
        skipIfMatchesAny: [
          /\b(shampoo|serum|skincare|beauty products|retail products|cosmetics sold)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.inventory'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Signature Cut & Finish',
        categoryLabel: 'Hair Service',
        price: 55,
      },
      {
        recordType: 'service',
        name: 'Express Styling',
        categoryLabel: 'Styling',
        price: 35,
      },
      {
        recordType: 'service',
        name: 'Deep Conditioning Ritual',
        categoryLabel: 'Treatment',
        price: 45,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your services',
        description: 'Set durations and pricing for your service menu.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set your availability',
        description: 'Configure stylist hours and opening schedule.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Create your first booking',
        description: 'Schedule a client appointment on your calendar.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for appointment-led beauty operations with counter checkout.',
  },
  healthcare: {
    categoryId: 'healthcare',
    terminology: {
      customers: 'Patients',
      customerSingular: 'Patient',
      bookings: 'Appointments',
      bookingSingular: 'Appointment',
      products: 'Treatments',
      services: 'Treatments',
      staff: 'Practitioners',
      locations: 'Clinics',
      projects: 'Care Plans',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.pos',
        reason: 'Take fast front-desk payments after visits.',
      },
      {
        moduleId: 'mod.inventory',
        reason: 'Manage medical supplies or clinical retail items.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Send appointment confirmations and follow-ups.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Digitize paper intake sheets and fee schedules.',
      },
    ],
    excludedModules: ['mod.online_store', 'mod.delivery'],
    questions: [
      {
        id: 'sells_physical_products',
        prompt: 'Do you also sell physical products at your clinic?',
        options: [
          { value: 'yes', label: 'Yes, we dispense or sell physical products' },
          { value: 'no', label: 'No, consultations and treatments only' },
        ],
        skipIfMatchesAny: [
          /\b(dispensary|pharmacy|frames|contact lenses|sell dental products|orthotics)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.inventory', 'mod.pos'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Initial Consultation',
        categoryLabel: 'Consultation',
        price: 80,
      },
      {
        recordType: 'service',
        name: 'Follow-up Assessment',
        categoryLabel: 'Consultation',
        price: 55,
      },
      {
        recordType: 'service',
        name: 'Standard Treatment Session',
        categoryLabel: 'Treatment',
        price: 110,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your treatments',
        description: 'Define treatment names, durations, and fees.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set your business hours',
        description: 'Set clinic consultation days and slot intervals.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Take your first appointment',
        description: 'Book a patient slot and test reminders.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for patient scheduling, clinical treatments, and front-desk billing.',
  },
  restaurants_cafes: {
    categoryId: 'restaurants_cafes',
    terminology: {
      customers: 'Guests',
      customerSingular: 'Guest',
      bookings: 'Reservations',
      bookingSingular: 'Reservation',
      products: 'Menu Items',
      services: 'Menu Items',
      staff: 'Staff',
      locations: 'Outlets',
      projects: 'Catering Orders',
    },
    coreModules: [
      'mod.catalogue',
      'mod.pos',
      'mod.orders',
      'mod.sales_history',
      'mod.inventory',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.bookings',
        reason: 'Accept and manage table reservations.',
      },
      {
        moduleId: 'mod.delivery',
        reason: 'Dispatch in-house or local delivery orders.',
      },
      {
        moduleId: 'mod.loyalty',
        reason: 'Bring back regular diners with points and perks.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Scan printed menus and supplier invoices.',
      },
    ],
    excludedModules: ['mod.field_service', 'mod.projects'],
    questions: [
      {
        id: 'provides_delivery',
        prompt: 'Do you provide delivery?',
        options: [
          { value: 'yes', label: 'Yes, we deliver orders' },
          { value: 'no', label: 'Dine-in and pickup only' },
        ],
        skipIfMatchesAny: [
          /\b(deliver|delivery|takeout and delivery|cloud kitchen|doorstep)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.delivery'] },
      },
      {
        id: 'accepts_reservations',
        prompt: 'Do you accept table reservations?',
        options: [
          { value: 'yes', label: 'Yes, guests book tables' },
          { value: 'no', label: 'Walk-in or counter order only' },
        ],
        skipIfMatchesAny: [
          /\b(table reservation|book a table|reservations|walk-in only|counter service)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.bookings'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'product',
        name: 'House Signature Plate',
        categoryLabel: 'Mains',
        price: 18,
      },
      {
        recordType: 'product',
        name: 'Artisan Espresso',
        categoryLabel: 'Beverages',
        price: 4.5,
      },
      {
        recordType: 'product',
        name: 'Seasonal Side Salad',
        categoryLabel: 'Sides',
        price: 8,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your menu items',
        description: 'Build categories, pricing, and modifiers.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set your service hours',
        description: 'Configure kitchen opening and cutoff times.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Record your first order',
        description: 'Ring up a test ticket in Point of Sale.',
        targetSection: 'pos',
      },
    ],
    defaultNotes:
      'Configured for high-speed counter POS, order flow, and ingredient stock.',
  },
  retail: {
    categoryId: 'retail',
    terminology: {
      customers: 'Customers',
      customerSingular: 'Customer',
      bookings: 'Pickups',
      bookingSingular: 'Pickup',
      products: 'Products',
      services: 'Services',
      staff: 'Associates',
      locations: 'Stores',
      projects: 'Orders',
    },
    coreModules: [
      'mod.catalogue',
      'mod.pos',
      'mod.inventory',
      'mod.orders',
      'mod.sales_history',
      'mod.crm',
      'mod.invoicing',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.procurement',
        reason: 'Manage supplier purchase orders and restocking.',
      },
      {
        moduleId: 'mod.delivery',
        reason: 'Coordinate local customer deliveries.',
      },
      {
        moduleId: 'mod.discounts',
        reason: 'Run seasonal markdowns and bundle offers.',
      },
      {
        moduleId: 'mod.loyalty',
        reason: 'Turn walk-in shoppers into repeat buyers.',
      },
    ],
    excludedModules: ['mod.field_service'],
    questions: [
      {
        id: 'provides_delivery',
        prompt: 'Do you provide delivery services to customers?',
        options: [
          { value: 'yes', label: 'Yes, we offer local or courier delivery' },
          { value: 'no', label: 'In-store shopping only' },
        ],
        skipIfMatchesAny: [/\b(deliver|home delivery|shipping|courier)\b/i],
        enableModulesByAnswer: { yes: ['mod.delivery'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'product',
        name: 'Everyday Essential Item',
        categoryLabel: 'Store Stock',
        price: 24,
      },
      {
        recordType: 'product',
        name: 'Featured Best Seller',
        categoryLabel: 'Store Stock',
        price: 49,
      },
      {
        recordType: 'product',
        name: 'Gift Bundle Pack',
        categoryLabel: 'Bundles',
        price: 75,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your products',
        description: 'Create SKUs, barcodes, and retail prices.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set up inventory',
        description: 'Enter opening stock counts and low-stock thresholds.',
        targetSection: 'inventory',
      },
      {
        id: 't3',
        title: 'Record your first sale',
        description: 'Complete a checkout using Point of Sale.',
        targetSection: 'pos',
      },
    ],
    defaultNotes:
      'Configured for retail checkout, SKU stock control, and customer receipts.',
  },
  ecommerce: {
    categoryId: 'ecommerce',
    terminology: {
      customers: 'Customers',
      customerSingular: 'Customer',
      bookings: 'Dispatches',
      bookingSingular: 'Dispatch',
      products: 'Products',
      services: 'Add-ons',
      staff: 'Team',
      locations: 'Warehouses',
      projects: 'Campaigns',
    },
    coreModules: [
      'mod.catalogue',
      'mod.orders',
      'mod.inventory',
      'mod.crm',
      'mod.invoicing',
      'mod.delivery',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.online_store',
        reason: 'Publish a synced web catalog for direct orders.',
      },
      {
        moduleId: 'mod.discounts',
        reason: 'Run promo codes and cart incentives.',
      },
      {
        moduleId: 'mod.marketing',
        reason: 'Automate abandoned cart and repeat buyer emails.',
      },
      { moduleId: 'mod.procurement', reason: 'Track supplier replenishment.' },
    ],
    excludedModules: ['mod.bookings', 'mod.field_service'],
    questions: [
      {
        id: 'needs_web_storefront',
        prompt:
          'Do you also want a Noxtill online storefront synced with your stock?',
        options: [
          { value: 'yes', label: 'Yes, include Online Storefront' },
          {
            value: 'no',
            label: 'No, I sell on existing marketplaces/channels',
          },
        ],
        skipIfMatchesAny: [
          /\b(shopify|amazon only|etsy only|marketplace only)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.online_store'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'product',
        name: 'Core Catalog SKU',
        categoryLabel: 'Online Catalog',
        price: 39,
      },
      {
        recordType: 'product',
        name: 'Starter Kit Bundle',
        categoryLabel: 'Bundles',
        price: 69,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your products',
        description: 'Import or create your online catalog SKUs.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set up inventory',
        description: 'Configure stock counts and warehouse alerts.',
        targetSection: 'inventory',
      },
      {
        id: 't3',
        title: 'Process your first order',
        description: 'Review order intake and dispatch status.',
        targetSection: 'orders',
      },
    ],
    defaultNotes:
      'Configured for order fulfillment, parcel dispatch, and synced stock.',
  },
  home_field_services: {
    categoryId: 'home_field_services',
    terminology: {
      customers: 'Clients',
      customerSingular: 'Client',
      bookings: 'Jobs',
      bookingSingular: 'Job',
      products: 'Parts & Materials',
      services: 'Services',
      staff: 'Technicians',
      locations: 'Service Areas',
      projects: 'Projects',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.field_service',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      { moduleId: 'mod.inventory', reason: 'Track spare parts and van stock.' },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Send technician arrival updates to clients.',
      },
      {
        moduleId: 'mod.reviews',
        reason: 'Request reviews right after job sign-off.',
      },
    ],
    excludedModules: ['mod.online_store'],
    questions: [
      {
        id: 'has_physical_workshop',
        prompt: 'Do you also operate a physical workshop or walk-in counter?',
        options: [
          {
            value: 'yes',
            label: 'Yes, we also have a physical workshop/counter',
          },
          { value: 'no', label: 'No, field dispatch only' },
        ],
        skipIfMatchesAny: [
          /\b(mobile only|on-site only|walk-in workshop|physical shop)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.pos', 'mod.inventory'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Diagnostic Call-Out',
        categoryLabel: 'Field Visit',
        price: 65,
      },
      {
        recordType: 'service',
        name: 'Standard Repair (1 hr)',
        categoryLabel: 'Labor',
        price: 95,
      },
      {
        recordType: 'service',
        name: 'Annual Maintenance Check',
        categoryLabel: 'Maintenance',
        price: 120,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your service rates',
        description: 'Set call-out fees, hourly rates, and common jobs.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Configure service hours',
        description: 'Set dispatch windows and technician coverage.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Schedule your first job',
        description: 'Assign a technician to a client job card.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for technician dispatch, job cards, and on-site invoicing.',
  },
  automotive: {
    categoryId: 'automotive',
    terminology: {
      customers: 'Vehicle Owners',
      customerSingular: 'Customer',
      bookings: 'Service Bays',
      bookingSingular: 'Booking',
      products: 'Parts & Tyres',
      services: 'Services',
      staff: 'Mechanics',
      locations: 'Garages',
      projects: 'Work Orders',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.field_service',
      'mod.inventory',
      'mod.pos',
      'mod.invoicing',
      'mod.team',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.procurement',
        reason: 'Order spare parts from suppliers.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Notify owners when their vehicle is ready.',
      },
      {
        moduleId: 'mod.reviews',
        reason: 'Build local trust with post-service feedback.',
      },
    ],
    excludedModules: ['mod.online_store'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Full Vehicle Inspection',
        categoryLabel: 'Diagnostics',
        price: 60,
      },
      {
        recordType: 'service',
        name: 'Oil & Filter Service',
        categoryLabel: 'Maintenance',
        price: 85,
      },
      {
        recordType: 'product',
        name: 'Synthetic Engine Oil (5L)',
        categoryLabel: 'Parts & Fluids',
        price: 48,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your services & parts',
        description: 'List labor packages and common spare parts.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set workshop hours',
        description: 'Configure service bay availability.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Open your first job card',
        description: 'Book a vehicle into a service bay.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for bay scheduling, parts inventory, and work-order billing.',
  },
  professional_services: {
    categoryId: 'professional_services',
    terminology: {
      customers: 'Clients',
      customerSingular: 'Client',
      bookings: 'Consultations',
      bookingSingular: 'Consultation',
      products: 'Packages',
      services: 'Services',
      staff: 'Consultants',
      locations: 'Offices',
      projects: 'Engagements',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.projects',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.bookings',
        reason: 'Let clients schedule discovery and review calls.',
      },
      {
        moduleId: 'mod.profit_analytics',
        reason: 'Track engagement margins and billable utilization.',
      },
      {
        moduleId: 'mod.workflows',
        reason: 'Automate invoice reminders and onboarding steps.',
      },
    ],
    excludedModules: ['mod.pos', 'mod.inventory', 'mod.delivery'],
    questions: [
      {
        id: 'billing_model',
        prompt: 'Do you bill hourly or per project?',
        options: [
          { value: 'hourly', label: 'Hourly or time-based billing' },
          { value: 'project', label: 'Fixed-fee per project or retainer' },
          { value: 'both', label: 'Both hourly and per-project' },
        ],
        skipIfMatchesAny: [
          /\b(hourly rate|per project|monthly retainer|fixed fee)\b/i,
        ],
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Strategy Discovery Session',
        categoryLabel: 'Advisory',
        price: 180,
      },
      {
        recordType: 'service',
        name: 'Monthly Advisory Retainer',
        categoryLabel: 'Retainer',
        price: 1500,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Define your service packages',
        description: 'Add hourly rates, retainers, or project tiers.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Add your first client',
        description: 'Create a client profile with billing contact.',
        targetSection: 'crm',
      },
      {
        id: 't3',
        title: 'Launch a client engagement',
        description: 'Set milestones and send your first invoice.',
        targetSection: 'projects',
      },
    ],
    defaultNotes:
      'Configured for client retainers, project milestones, and professional invoicing.',
  },
  education_training: {
    categoryId: 'education_training',
    terminology: {
      customers: 'Students',
      customerSingular: 'Student',
      bookings: 'Classes',
      bookingSingular: 'Class',
      products: 'Study Materials',
      services: 'Courses',
      staff: 'Instructors',
      locations: 'Campuses',
      projects: 'Cohorts',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.loyalty',
        reason: 'Manage multi-session passes and term enrollments.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Send class schedule reminders to students and parents.',
      },
      {
        moduleId: 'mod.pos',
        reason: 'Collect walk-in enrollment fees and book payments.',
      },
    ],
    excludedModules: ['mod.field_service', 'mod.delivery'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Standard Group Class',
        categoryLabel: 'Courses',
        price: 45,
      },
      {
        recordType: 'service',
        name: '1-on-1 Coaching Session',
        categoryLabel: 'Private',
        price: 70,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your courses',
        description: 'Set class durations, batch capacity, and tuition fees.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set teaching hours',
        description: 'Configure instructor schedules and room slots.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Enroll your first student',
        description: 'Book a student into a class or lesson.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for student enrollments, class timetables, and tuition billing.',
  },
  fitness_wellness: {
    categoryId: 'fitness_wellness',
    terminology: {
      customers: 'Members',
      customerSingular: 'Member',
      bookings: 'Classes',
      bookingSingular: 'Class',
      products: 'Supplements & Gear',
      services: 'Sessions & Plans',
      staff: 'Instructors',
      locations: 'Studios',
      projects: 'Programmes',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.loyalty',
      'mod.pos',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.inventory',
        reason: 'Sell studio gear, apparel, or nutrition items.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Automate class reminders and renewal nudges.',
      },
      { moduleId: 'mod.reviews', reason: 'Gather member feedback on classes.' },
    ],
    excludedModules: ['mod.field_service'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Drop-in Studio Class',
        categoryLabel: 'Classes',
        price: 22,
      },
      {
        recordType: 'service',
        name: 'Monthly Unlimited Membership',
        categoryLabel: 'Memberships',
        price: 119,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your classes & memberships',
        description: 'Create class types and recurring pass options.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set studio timetable',
        description: 'Configure weekly schedule and capacity.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Book your first member',
        description: 'Reserve a class spot or issue a membership.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for class rosters, recurring memberships, and instructor schedules.',
  },
  events_catering: {
    categoryId: 'events_catering',
    terminology: {
      customers: 'Clients',
      customerSingular: 'Client',
      bookings: 'Event Bookings',
      bookingSingular: 'Event Booking',
      products: 'Menus & Packages',
      services: 'Event Services',
      staff: 'Crew',
      locations: 'Venues',
      projects: 'Events',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.orders',
      'mod.invoicing',
      'mod.projects',
      'mod.team',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.inventory',
        reason: 'Track rental equipment, linens, and supplies.',
      },
      {
        moduleId: 'mod.delivery',
        reason: 'Coordinate catering drops and venue setup.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Digitize supplier quotes and guest sheets.',
      },
    ],
    excludedModules: ['mod.online_store'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Full-Service Event Package',
        categoryLabel: 'Packages',
        price: 1200,
      },
      {
        recordType: 'service',
        name: 'Per-Guest Buffet Catering',
        categoryLabel: 'Catering',
        price: 32,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your event packages',
        description: 'Set per-guest pricing, menus, and hire rates.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set booking lead times',
        description: 'Configure event calendar availability.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Create your first event booking',
        description: 'Schedule an event date and issue a deposit invoice.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for event reservations, custom quotes, and deposit invoicing.',
  },
  hospitality: {
    categoryId: 'hospitality',
    terminology: {
      customers: 'Guests',
      customerSingular: 'Guest',
      bookings: 'Reservations',
      bookingSingular: 'Reservation',
      products: 'Extras & Dining',
      services: 'Rooms & Stays',
      staff: 'Staff',
      locations: 'Properties',
      projects: 'Group Stays',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.pos',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.whatsapp',
        reason: 'Send pre-arrival instructions and check-in codes.',
      },
      {
        moduleId: 'mod.reviews',
        reason: 'Collect guest feedback after checkout.',
      },
      {
        moduleId: 'mod.loyalty',
        reason: 'Reward returning direct-booking guests.',
      },
    ],
    excludedModules: ['mod.field_service'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Standard Double Room (Nightly)',
        categoryLabel: 'Rooms',
        price: 125,
      },
      {
        recordType: 'service',
        name: 'Deluxe Suite (Nightly)',
        categoryLabel: 'Rooms',
        price: 210,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your rooms & rates',
        description: 'List room types, nightly pricing, and add-ons.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set check-in & check-out rules',
        description: 'Configure arrival times and property policies.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Log your first reservation',
        description: 'Record a guest stay on the calendar.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for guest stays, room reservations, and front-desk billing.',
  },
  real_estate: {
    categoryId: 'real_estate',
    terminology: {
      customers: 'Clients & Tenants',
      customerSingular: 'Contact',
      bookings: 'Viewings',
      bookingSingular: 'Viewing',
      products: 'Listings',
      services: 'Management Services',
      staff: 'Agents',
      locations: 'Properties',
      projects: 'Deals & Leases',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.projects',
      'mod.invoicing',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.workflows',
        reason: 'Automate lease renewal and rent reminders.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Coordinate property viewings quickly.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Digitize paper lease records and inspection notes.',
      },
    ],
    excludedModules: ['mod.pos', 'mod.delivery'],
    questions: [],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Property Viewing Appointment',
        categoryLabel: 'Viewings',
        price: 0,
      },
      {
        recordType: 'service',
        name: 'Monthly Property Management Fee',
        categoryLabel: 'Management',
        price: 250,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your listings or services',
        description: 'Create active property units or brokerage fees.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Import your contact list',
        description: 'Add buyers, landlords, or tenants to CRM.',
        targetSection: 'crm',
      },
      {
        id: 't3',
        title: 'Schedule your first viewing',
        description: 'Assign an agent and send viewing details.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for property viewings, tenant/client CRM, and commission tracking.',
  },
  pet_services: {
    categoryId: 'pet_services',
    terminology: {
      customers: 'Pet Owners',
      customerSingular: 'Pet Owner',
      bookings: 'Appointments',
      bookingSingular: 'Appointment',
      products: 'Pet Supplies',
      services: 'Pet Services',
      staff: 'Specialists',
      locations: 'Centres',
      projects: 'Care Plans',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.bookings',
      'mod.pos',
      'mod.sales_history',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.inventory',
        reason: 'Manage pet food, treats, and grooming retail.',
      },
      {
        moduleId: 'mod.whatsapp',
        reason: 'Message owners when pets are ready for pickup.',
      },
      {
        moduleId: 'mod.loyalty',
        reason: 'Offer recurring grooming and daycare bundles.',
      },
    ],
    excludedModules: ['mod.field_service'],
    questions: [
      {
        id: 'sells_pet_supplies',
        prompt: 'Do you also sell pet food, treats, or accessories?',
        options: [
          { value: 'yes', label: 'Yes, we sell pet supplies' },
          { value: 'no', label: 'Services only' },
        ],
        skipIfMatchesAny: [
          /\b(pet food|pet supplies|accessories|treats|retail)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.inventory'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Full Bath & Groom',
        categoryLabel: 'Grooming',
        price: 60,
      },
      {
        recordType: 'service',
        name: 'Nail Trim & Brush',
        categoryLabel: 'Care',
        price: 25,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your pet services',
        description: 'Set prices by coat size, breed, or stay duration.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set opening hours',
        description: 'Configure drop-off and pickup windows.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Take your first appointment',
        description: 'Schedule a pet visit and owner profile.',
        targetSection: 'bookings',
      },
    ],
    defaultNotes:
      'Configured for pet owner profiles, appointment slots, and counter checkout.',
  },
  wholesale_distribution: {
    categoryId: 'wholesale_distribution',
    terminology: {
      customers: 'Trade Buyers',
      customerSingular: 'Buyer',
      bookings: 'Deliveries',
      bookingSingular: 'Dispatch',
      products: 'Catalogue SKUs',
      services: 'Fulfillment Services',
      staff: 'Team',
      locations: 'Warehouses',
      projects: 'Contracts',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.inventory',
      'mod.orders',
      'mod.invoicing',
      'mod.procurement',
      'mod.credit_khata',
      'mod.reports',
      'mod.team',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.pos',
        reason: 'Support walk-in wholesale counter billing.',
      },
      {
        moduleId: 'mod.delivery',
        reason: 'Track route dispatches and driver deliveries.',
      },
      {
        moduleId: 'mod.discounts',
        reason: 'Apply volume pricing and trade tiers.',
      },
      {
        moduleId: 'mod.profit_analytics',
        reason: 'Monitor wholesale margins by SKU and buyer.',
      },
    ],
    excludedModules: ['mod.bookings'],
    questions: [
      {
        id: 'walk_in_trade_counter',
        prompt: 'Do trade buyers purchase directly at a walk-in counter?',
        options: [
          { value: 'yes', label: 'Yes, we have a walk-in trade counter' },
          { value: 'no', label: 'No, order-based dispatch only' },
        ],
        skipIfMatchesAny: [
          /\b(cash & carry|cash and carry|walk-in|trade counter)\b/i,
        ],
        enableModulesByAnswer: { yes: ['mod.pos', 'mod.sales_history'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'product',
        name: 'Wholesale Carton (24 units)',
        categoryLabel: 'Bulk SKUs',
        price: 140,
      },
      {
        recordType: 'product',
        name: 'Trade Pallet Pack',
        categoryLabel: 'Bulk SKUs',
        price: 890,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your wholesale SKUs',
        description: 'Set case quantities, wholesale prices, and stock.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Add trade buyers & credit limits',
        description: 'Configure buyer accounts and payment terms.',
        targetSection: 'crm',
      },
      {
        id: 't3',
        title: 'Create your first trade order',
        description: 'Record a bulk order and generate an invoice.',
        targetSection: 'orders',
      },
    ],
    defaultNotes:
      'Configured for B2B bulk orders, inventory control, suppliers, and trade credit.',
  },
  other: {
    categoryId: 'other',
    terminology: {
      customers: 'Customers',
      customerSingular: 'Customer',
      bookings: 'Bookings',
      bookingSingular: 'Booking',
      products: 'Products',
      services: 'Services',
      staff: 'Team',
      locations: 'Locations',
      projects: 'Projects',
    },
    coreModules: [
      'mod.crm',
      'mod.catalogue',
      'mod.invoicing',
      'mod.orders',
      'mod.team',
      'mod.reports',
    ],
    suggestedModules: [
      {
        moduleId: 'mod.bookings',
        reason: 'Add calendar appointments if you schedule clients.',
      },
      {
        moduleId: 'mod.pos',
        reason: 'Accept fast in-person counter payments.',
      },
      {
        moduleId: 'mod.inventory',
        reason: 'Track physical goods and stock levels.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Convert paper price lists and invoices.',
      },
    ],
    excludedModules: [],
    questions: [
      {
        id: 'takes_appointments',
        prompt:
          'Do customers book scheduled appointments or sessions with you?',
        options: [
          { value: 'yes', label: 'Yes, we schedule appointments' },
          { value: 'no', label: 'No scheduled appointments' },
        ],
        enableModulesByAnswer: { yes: ['mod.bookings'] },
      },
      {
        id: 'tracks_physical_stock',
        prompt:
          'Do you manage physical inventory or sell items over a counter?',
        options: [
          { value: 'yes', label: 'Yes, we track physical stock' },
          { value: 'no', label: 'No physical inventory' },
        ],
        enableModulesByAnswer: { yes: ['mod.inventory', 'mod.pos'] },
      },
    ],
    sampleSeeds: [
      {
        recordType: 'service',
        name: 'Standard Service',
        categoryLabel: 'Core Offering',
        price: 50,
      },
      {
        recordType: 'product',
        name: 'Featured Item',
        categoryLabel: 'Catalogue',
        price: 30,
      },
    ],
    initialTasks: [
      {
        id: 't1',
        title: 'Add your products or services',
        description: 'Set up what you offer and your pricing.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set your business hours',
        description: 'Configure operating schedule and timezone.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Add your first customer',
        description: 'Create a customer record and log activity.',
        targetSection: 'crm',
      },
    ],
    defaultNotes:
      'Flexible general business workspace ready for customization.',
  },
};

export const SUBCATEGORY_DELTAS: Record<string, SubcategoryDelta> = {
  'healthcare.dental': {
    subcategoryId: 'healthcare.dental',
    terminologyOverride: {
      customers: 'Patients',
      customerSingular: 'Patient',
      bookings: 'Appointments',
      products: 'Treatments',
      services: 'Treatments',
      staff: 'Dentists & Hygienists',
      locations: 'Clinics',
    },
    sampleSeedsOverride: [
      {
        recordType: 'service',
        name: 'Routine Check-up',
        categoryLabel: 'Preventive',
        price: 65,
      },
      {
        recordType: 'service',
        name: 'Teeth Cleaning & Polish',
        categoryLabel: 'Hygiene',
        price: 95,
      },
      {
        recordType: 'service',
        name: 'Composite Filling',
        categoryLabel: 'Restorative',
        price: 160,
      },
      {
        recordType: 'service',
        name: 'Teeth Whitening',
        categoryLabel: 'Cosmetic',
        price: 280,
      },
      {
        recordType: 'service',
        name: 'Simple Extraction',
        categoryLabel: 'Surgical',
        price: 190,
      },
    ],
    initialTasksOverride: [
      {
        id: 't1',
        title: 'Add your treatments',
        description: 'Configure cleaning, check-up, and procedure fees.',
        targetSection: 'catalogue',
      },
      {
        id: 't2',
        title: 'Set your business hours',
        description: 'Set clinic chairs and dentist availability.',
        targetSection: 'settings',
      },
      {
        id: 't3',
        title: 'Take your first appointment',
        description: 'Schedule a patient appointment on your calendar.',
        targetSection: 'bookings',
      },
    ],
  },
  'healthcare.physiotherapy': {
    subcategoryId: 'healthcare.physiotherapy',
    terminologyOverride: {
      projects: 'Treatment Plans',
      staff: 'Physiotherapists',
    },
    addCoreModules: ['mod.projects'],
    sampleSeedsOverride: [
      {
        recordType: 'service',
        name: 'Initial Assessment',
        categoryLabel: 'Assessment',
        price: 90,
      },
      {
        recordType: 'service',
        name: 'Follow-up Session',
        categoryLabel: 'Treatment',
        price: 70,
      },
      {
        recordType: 'service',
        name: 'Home Programme Plan',
        categoryLabel: 'Rehab',
        price: 40,
      },
    ],
  },
  'healthcare.optician': {
    subcategoryId: 'healthcare.optician',
    addCoreModules: ['mod.inventory', 'mod.pos'],
    questionsOverride: [],
  },
  'salons_beauty.hair_salon': {
    subcategoryId: 'salons_beauty.hair_salon',
    terminologyOverride: { staff: 'Stylists', services: 'Hair Services' },
    sampleSeedsOverride: [
      {
        recordType: 'service',
        name: 'Wash, Cut & Blowdry',
        categoryLabel: 'Haircuts',
        price: 60,
      },
      {
        recordType: 'service',
        name: 'Full Colour & Gloss',
        categoryLabel: 'Colour',
        price: 130,
      },
      {
        recordType: 'service',
        name: 'Keratin Smoothing',
        categoryLabel: 'Treatments',
        price: 185,
      },
    ],
  },
  'salons_beauty.barbershop': {
    subcategoryId: 'salons_beauty.barbershop',
    terminologyOverride: { staff: 'Barbers', customers: 'Clients' },
    sampleSeedsOverride: [
      {
        recordType: 'service',
        name: 'Precision Haircut',
        categoryLabel: 'Cuts',
        price: 32,
      },
      {
        recordType: 'service',
        name: 'Hot Towel Shave & Beard Trim',
        categoryLabel: 'Grooming',
        price: 28,
      },
    ],
  },
  'restaurants_cafes.cloud_kitchen': {
    subcategoryId: 'restaurants_cafes.cloud_kitchen',
    addCoreModules: ['mod.delivery'],
    removeCoreModules: [],
    questionsOverride: [],
  },
  'wholesale_distribution.cash_and_carry': {
    subcategoryId: 'wholesale_distribution.cash_and_carry',
    addCoreModules: ['mod.pos', 'mod.sales_history', 'mod.profit_analytics'],
    addSuggestedModules: [
      { moduleId: 'mod.delivery', reason: 'Coordinate trade bulk deliveries.' },
      {
        moduleId: 'mod.discounts',
        reason: 'Configure carton and volume tier pricing.',
      },
      { moduleId: 'mod.loyalty', reason: 'Reward repeat wholesale buyers.' },
      {
        moduleId: 'mod.bi',
        reason: 'Track branch margins and cash-and-carry turnover.',
      },
      {
        moduleId: 'mod.photo_digitizer',
        reason: 'Digitize supplier bills and stock sheets.',
      },
      {
        moduleId: 'mod.marketing',
        reason: 'Send restock & seasonal trade offers.',
      },
    ],
    questionsOverride: [],
  },
  'education_training.driving_school': {
    subcategoryId: 'education_training.driving_school',
    terminologyOverride: {
      bookings: 'Driving Lessons',
      staff: 'Instructors',
      services: 'Lesson Packages',
    },
    sampleSeedsOverride: [
      {
        recordType: 'service',
        name: '1-Hour Behind-the-Wheel Lesson',
        categoryLabel: 'Lessons',
        price: 55,
      },
      {
        recordType: 'service',
        name: '10-Lesson Road Test Package',
        categoryLabel: 'Packages',
        price: 490,
      },
    ],
  },
};

export interface ResolvedProfile {
  categoryId: string;
  subcategoryId: string;
  terminology: TerminologyMap;
  coreModules: string[];
  suggestedModules: { moduleId: string; reason: string }[];
  excludedModules: string[];
  questions: OperationsQuestion[];
  sampleSeeds: SampleSeedItem[];
  initialTasks: [InitialTaskTemplate, InitialTaskTemplate, InitialTaskTemplate];
}

export function resolveBusinessProfile(
  categoryId: string,
  subcategoryId: string,
): ResolvedProfile {
  const base = BASE_PROFILES[categoryId] ?? BASE_PROFILES.other;
  const delta = SUBCATEGORY_DELTAS[subcategoryId];

  const terminology: TerminologyMap = {
    ...base.terminology,
    ...(delta?.terminologyOverride ?? {}),
  };

  let coreModules = [...base.coreModules];
  if (delta?.addCoreModules) {
    for (const id of delta.addCoreModules) {
      if (!coreModules.includes(id)) coreModules.push(id);
    }
  }
  if (delta?.removeCoreModules) {
    coreModules = coreModules.filter(
      (id) => !delta.removeCoreModules!.includes(id),
    );
  }

  const suggestedMap = new Map<string, string>();
  for (const s of base.suggestedModules) {
    if (!coreModules.includes(s.moduleId)) {
      suggestedMap.set(s.moduleId, s.reason);
    }
  }
  if (delta?.addSuggestedModules) {
    for (const s of delta.addSuggestedModules) {
      if (!coreModules.includes(s.moduleId)) {
        suggestedMap.set(s.moduleId, s.reason);
      }
    }
  }

  return {
    categoryId: base.categoryId,
    subcategoryId,
    terminology,
    coreModules: coreModules.filter((id) => Boolean(getModuleById(id))),
    suggestedModules: Array.from(suggestedMap.entries())
      .filter(([id]) => Boolean(getModuleById(id)))
      .map(([moduleId, reason]) => ({ moduleId, reason })),
    excludedModules: base.excludedModules,
    questions: delta?.questionsOverride ?? base.questions,
    sampleSeeds: delta?.sampleSeedsOverride ?? base.sampleSeeds,
    initialTasks: delta?.initialTasksOverride ?? base.initialTasks,
  };
}

/**
 * Smart-skipping engine: returns only meaningful unanswered operations questions
 * based on category/subcategory and existing description/website context.
 */
export function getFilteredOperationsQuestions(
  categoryId: string,
  subcategoryId: string,
  businessDescription: string,
  websiteText: string = '',
): OperationsQuestion[] {
  const profile = resolveBusinessProfile(categoryId, subcategoryId);
  const combinedText = `${businessDescription}\n${websiteText}`.trim();

  return profile.questions.filter((q) => {
    if (!q.skipIfMatchesAny || q.skipIfMatchesAny.length === 0) return true;
    return !q.skipIfMatchesAny.some((pattern) => pattern.test(combinedText));
  });
}

export function applyOperationsAnswersToModules(
  baseModules: string[],
  questions: OperationsQuestion[],
  answers: Record<string, string>,
): string[] {
  const set = new Set(baseModules);
  for (const q of questions) {
    const answer = answers[q.id];
    if (answer && q.enableModulesByAnswer?.[answer]) {
      for (const modId of q.enableModulesByAnswer[answer]) {
        if (getModuleById(modId)) set.add(modId);
      }
    }
  }
  return Array.from(set);
}

export type TeamSizeOption = 'just_me' | '2_5' | '6_15' | '16_39' | '40_plus';
export type LocationRangeOption = '1' | '2_3' | '4_9' | '10_plus';
