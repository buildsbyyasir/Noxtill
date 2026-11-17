export interface SubcategoryDef {
  id: string;
  categoryId: string;
  name: string;
  aliases: string[];
}

export interface CategoryDef {
  id: string;
  name: string;
  description: string;
  aliases: string[];
  subcategories: SubcategoryDef[];
}

export const BUSINESS_CATEGORIES: CategoryDef[] = [
  {
    id: 'salons_beauty',
    name: 'Salons & Beauty',
    description:
      'Hair styling, grooming, skin care, nail studios, and aesthetic treatments.',
    aliases: ['beauty', 'salon', 'grooming', 'aesthetics', 'parlour', 'parlor'],
    subcategories: [
      {
        id: 'salons_beauty.hair_salon',
        categoryId: 'salons_beauty',
        name: 'Hair salon',
        aliases: ['hairdresser', 'hair stylist', 'blowout', 'coloring'],
      },
      {
        id: 'salons_beauty.barbershop',
        categoryId: 'salons_beauty',
        name: 'Barbershop',
        aliases: ['barber', 'men grooming', 'shave', 'fade'],
      },
      {
        id: 'salons_beauty.nail_salon',
        categoryId: 'salons_beauty',
        name: 'Nail salon',
        aliases: ['manicure', 'pedicure', 'gel nails', 'acrylic'],
      },
      {
        id: 'salons_beauty.spa',
        categoryId: 'salons_beauty',
        name: 'Spa',
        aliases: ['day spa', 'facial', 'relaxation', 'sauna'],
      },
      {
        id: 'salons_beauty.beauty_parlour',
        categoryId: 'salons_beauty',
        name: 'Beauty parlour',
        aliases: ['beauty parlor', 'bridal makeup', 'threading', 'waxing'],
      },
      {
        id: 'salons_beauty.makeup_artist',
        categoryId: 'salons_beauty',
        name: 'Makeup artist',
        aliases: ['mua', 'bridal', 'cosmetics', 'editorial makeup'],
      },
      {
        id: 'salons_beauty.tattoo_studio',
        categoryId: 'salons_beauty',
        name: 'Tattoo studio',
        aliases: ['tattoo', 'piercing', 'ink', 'body art'],
      },
      {
        id: 'salons_beauty.lashes_brows',
        categoryId: 'salons_beauty',
        name: 'Lashes & brows',
        aliases: ['eyelash extensions', 'microblading', 'brow lamination'],
      },
    ],
  },
  {
    id: 'healthcare',
    name: 'Healthcare & Clinics',
    description:
      'Medical practices, patient appointments, treatments, and diagnostics.',
    aliases: ['clinic', 'medical', 'health', 'doctor', 'practice'],
    subcategories: [
      {
        id: 'healthcare.dental',
        categoryId: 'healthcare',
        name: 'Dental clinic',
        aliases: [
          'dentist',
          'orthodontics',
          'teeth cleaning',
          'dental care',
          'implant',
        ],
      },
      {
        id: 'healthcare.medical_clinic',
        categoryId: 'healthcare',
        name: 'Medical clinic',
        aliases: [
          'doctor',
          'gp',
          'family medicine',
          'polyclinic',
          'outpatient',
        ],
      },
      {
        id: 'healthcare.physiotherapy',
        categoryId: 'healthcare',
        name: 'Physiotherapy',
        aliases: ['physical therapy', 'rehab', 'chiropractic', 'sports injury'],
      },
      {
        id: 'healthcare.optician',
        categoryId: 'healthcare',
        name: 'Optician',
        aliases: [
          'optometry',
          'eye clinic',
          'glasses',
          'eyewear',
          'contact lenses',
        ],
      },
      {
        id: 'healthcare.dermatology',
        categoryId: 'healthcare',
        name: 'Dermatology & aesthetics',
        aliases: ['dermatologist', 'skin clinic', 'laser treatment', 'medspa'],
      },
      {
        id: 'healthcare.diagnostic_lab',
        categoryId: 'healthcare',
        name: 'Diagnostic lab',
        aliases: ['pathology', 'blood test', 'radiology', 'imaging', 'lab'],
      },
      {
        id: 'healthcare.mental_health',
        categoryId: 'healthcare',
        name: 'Mental health practice',
        aliases: ['therapy', 'psychologist', 'counseling', 'psychiatry'],
      },
    ],
  },
  {
    id: 'restaurants_cafes',
    name: 'Restaurants & Cafés',
    description:
      'Dining rooms, table service, takeout, coffee bars, and commercial kitchens.',
    aliases: ['food', 'dining', 'f&b', 'hospitality food', 'eatery'],
    subcategories: [
      {
        id: 'restaurants_cafes.restaurant',
        categoryId: 'restaurants_cafes',
        name: 'Restaurant',
        aliases: ['bistro', 'diner', 'fine dining', 'casual dining', 'eatery'],
      },
      {
        id: 'restaurants_cafes.cafe',
        categoryId: 'restaurants_cafes',
        name: 'Café',
        aliases: ['coffee shop', 'espresso bar', 'tea house', 'coffeehouse'],
      },
      {
        id: 'restaurants_cafes.fast_food',
        categoryId: 'restaurants_cafes',
        name: 'Fast food',
        aliases: ['qsr', 'burger', 'pizza', 'takeaway', 'quick service'],
      },
      {
        id: 'restaurants_cafes.bakery',
        categoryId: 'restaurants_cafes',
        name: 'Bakery',
        aliases: ['pastry', 'patisserie', 'bread', 'cake shop'],
      },
      {
        id: 'restaurants_cafes.cloud_kitchen',
        categoryId: 'restaurants_cafes',
        name: 'Cloud kitchen',
        aliases: ['ghost kitchen', 'delivery kitchen', 'virtual restaurant'],
      },
      {
        id: 'restaurants_cafes.food_truck',
        categoryId: 'restaurants_cafes',
        name: 'Food truck',
        aliases: ['street food', 'mobile food', 'food stall'],
      },
      {
        id: 'restaurants_cafes.juice_dessert',
        categoryId: 'restaurants_cafes',
        name: 'Juice & dessert bar',
        aliases: ['ice cream', 'gelato', 'smoothie', 'boba', 'bubble tea'],
      },
      {
        id: 'restaurants_cafes.bar',
        categoryId: 'restaurants_cafes',
        name: 'Bar',
        aliases: ['pub', 'lounge', 'cocktail bar', 'taproom'],
      },
    ],
  },
  {
    id: 'retail',
    name: 'Retail & Shopping',
    description:
      'Brick-and-mortar shops, counter checkout, merchandise, and stock control.',
    aliases: ['shop', 'store', 'merchandise', 'pos retail'],
    subcategories: [
      {
        id: 'retail.clothing',
        categoryId: 'retail',
        name: 'Clothing',
        aliases: ['apparel', 'fashion', 'boutique', 'garments', 'shoes'],
      },
      {
        id: 'retail.grocery',
        categoryId: 'retail',
        name: 'Grocery & mini-mart',
        aliases: [
          'supermarket',
          'convenience store',
          'kirana',
          'corner shop',
          'bodega',
        ],
      },
      {
        id: 'retail.electronics',
        categoryId: 'retail',
        name: 'Electronics',
        aliases: ['appliances', 'computers', 'gadgets', 'tech store'],
      },
      {
        id: 'retail.mobile_phone',
        categoryId: 'retail',
        name: 'Mobile phone shop',
        aliases: ['smartphone store', 'cell phone', 'phone accessories', 'sim'],
      },
      {
        id: 'retail.pharmacy',
        categoryId: 'retail',
        name: 'Pharmacy',
        aliases: ['chemist', 'drugstore', 'apothecary', 'medical store'],
      },
      {
        id: 'retail.hardware',
        categoryId: 'retail',
        name: 'Hardware',
        aliases: ['tools', 'building supplies', 'paint store', 'diy'],
      },
      {
        id: 'retail.jewellery',
        categoryId: 'retail',
        name: 'Jewellery',
        aliases: ['jewelry', 'gold', 'watches', 'gems'],
      },
      {
        id: 'retail.stationery_books',
        categoryId: 'retail',
        name: 'Stationery & books',
        aliases: ['bookstore', 'office supplies', 'gift shop'],
      },
      {
        id: 'retail.furniture',
        categoryId: 'retail',
        name: 'Furniture',
        aliases: ['home decor', 'mattress', 'furnishings'],
      },
    ],
  },
  {
    id: 'ecommerce',
    name: 'E-commerce & Online Sellers',
    description:
      'Direct-to-consumer stores, social commerce, marketplaces, and parcel fulfillment.',
    aliases: ['online business', 'd2c', 'webshop', 'digital store'],
    subcategories: [
      {
        id: 'ecommerce.online_store',
        categoryId: 'ecommerce',
        name: 'Online store',
        aliases: ['shopify', 'webstore', 'd2c brand', 'ecommerce website'],
      },
      {
        id: 'ecommerce.marketplace_seller',
        categoryId: 'ecommerce',
        name: 'Marketplace seller',
        aliases: ['amazon seller', 'ebay', 'etsy', 'noon', 'daraz'],
      },
      {
        id: 'ecommerce.social_seller',
        categoryId: 'ecommerce',
        name: 'Social seller',
        aliases: [
          'instagram shop',
          'tiktok shop',
          'whatsapp store',
          'facebook shop',
        ],
      },
      {
        id: 'ecommerce.dropshipper',
        categoryId: 'ecommerce',
        name: 'Dropshipper',
        aliases: ['dropshipping', 'print on demand'],
      },
      {
        id: 'ecommerce.subscription_box',
        categoryId: 'ecommerce',
        name: 'Subscription box',
        aliases: ['recurring box', 'monthly box', 'curated subscription'],
      },
    ],
  },
  {
    id: 'home_field_services',
    name: 'Home & Field Services',
    description:
      'Dispatched technicians, on-site repairs, maintenance jobs, and field quotes.',
    aliases: ['trades', 'contractor', 'field service', 'repair', 'maintenance'],
    subcategories: [
      {
        id: 'home_field_services.plumbing',
        categoryId: 'home_field_services',
        name: 'Plumbing',
        aliases: ['plumber', 'pipe repair', 'drain cleaning', 'water heater'],
      },
      {
        id: 'home_field_services.electrical',
        categoryId: 'home_field_services',
        name: 'Electrical',
        aliases: ['electrician', 'wiring', 'breaker', 'lighting install'],
      },
      {
        id: 'home_field_services.ac_refrigeration',
        categoryId: 'home_field_services',
        name: 'AC & refrigeration',
        aliases: ['hvac', 'air conditioning', 'cooling repair', 'heating'],
      },
      {
        id: 'home_field_services.cleaning',
        categoryId: 'home_field_services',
        name: 'Cleaning services',
        aliases: [
          'maid service',
          'janitorial',
          'deep cleaning',
          'carpet cleaning',
        ],
      },
      {
        id: 'home_field_services.pest_control',
        categoryId: 'home_field_services',
        name: 'Pest control',
        aliases: ['exterminator', 'fumigation', 'termite'],
      },
      {
        id: 'home_field_services.painting',
        categoryId: 'home_field_services',
        name: 'Painting',
        aliases: ['house painter', 'interior painting', 'decorating'],
      },
      {
        id: 'home_field_services.carpentry',
        categoryId: 'home_field_services',
        name: 'Carpentry',
        aliases: ['woodwork', 'joinery', 'cabinet maker'],
      },
      {
        id: 'home_field_services.handyman',
        categoryId: 'home_field_services',
        name: 'Handyman',
        aliases: ['home repair', 'odd jobs', 'property maintenance'],
      },
      {
        id: 'home_field_services.landscaping',
        categoryId: 'home_field_services',
        name: 'Landscaping',
        aliases: ['gardening', 'lawn care', 'tree service'],
      },
      {
        id: 'home_field_services.solar',
        categoryId: 'home_field_services',
        name: 'Solar installation',
        aliases: ['solar panels', 'photovoltaic', 'inverter install'],
      },
    ],
  },
  {
    id: 'automotive',
    name: 'Automotive',
    description:
      'Vehicle servicing, repair bays, detailing, parts sales, and fleet rentals.',
    aliases: ['auto', 'car', 'vehicle', 'garage', 'motors'],
    subcategories: [
      {
        id: 'automotive.workshop_garage',
        categoryId: 'automotive',
        name: 'Workshop & garage',
        aliases: ['mechanic', 'auto repair', 'car service', 'body shop'],
      },
      {
        id: 'automotive.car_wash',
        categoryId: 'automotive',
        name: 'Car wash & detailing',
        aliases: ['auto detailing', 'ceramic coating', 'valeting'],
      },
      {
        id: 'automotive.tyre_shop',
        categoryId: 'automotive',
        name: 'Tyre shop',
        aliases: ['tire shop', 'wheel alignment', 'puncture'],
      },
      {
        id: 'automotive.spare_parts',
        categoryId: 'automotive',
        name: 'Spare parts',
        aliases: ['auto parts', 'car accessories', 'oem parts'],
      },
      {
        id: 'automotive.car_rental',
        categoryId: 'automotive',
        name: 'Car rental',
        aliases: ['rent a car', 'vehicle hire', 'fleet rental'],
      },
      {
        id: 'automotive.bike_repair',
        categoryId: 'automotive',
        name: 'Bike repair',
        aliases: ['motorcycle repair', 'bicycle shop', 'two wheeler service'],
      },
    ],
  },
  {
    id: 'professional_services',
    name: 'Professional Services',
    description:
      'Client engagements, project retainers, proposals, and advisory billing.',
    aliases: ['agency', 'firm', 'b2b services', 'practice', 'studio'],
    subcategories: [
      {
        id: 'professional_services.consulting',
        categoryId: 'professional_services',
        name: 'Consulting',
        aliases: ['management consultant', 'advisory', 'business coach'],
      },
      {
        id: 'professional_services.accounting_tax',
        categoryId: 'professional_services',
        name: 'Accounting & tax',
        aliases: ['cpa', 'bookkeeping', 'audit', 'tax advisor'],
      },
      {
        id: 'professional_services.legal',
        categoryId: 'professional_services',
        name: 'Legal practice',
        aliases: ['law firm', 'attorney', 'lawyer', 'solicitor', 'notary'],
      },
      {
        id: 'professional_services.marketing_agency',
        categoryId: 'professional_services',
        name: 'Marketing agency',
        aliases: ['digital marketing', 'seo agency', 'creative agency', 'pr'],
      },
      {
        id: 'professional_services.design_studio',
        categoryId: 'professional_services',
        name: 'Design studio',
        aliases: ['graphic design', 'branding', 'ui ux', 'interior design'],
      },
      {
        id: 'professional_services.it_services',
        categoryId: 'professional_services',
        name: 'IT services',
        aliases: ['msp', 'software agency', 'web development', 'tech support'],
      },
      {
        id: 'professional_services.photography',
        categoryId: 'professional_services',
        name: 'Photography',
        aliases: ['photographer', 'photo studio', 'videography'],
      },
      {
        id: 'professional_services.architecture',
        categoryId: 'professional_services',
        name: 'Architecture',
        aliases: ['architect', 'engineering firm', 'urban planning'],
      },
      {
        id: 'professional_services.recruitment',
        categoryId: 'professional_services',
        name: 'Recruitment',
        aliases: ['staffing agency', 'headhunter', 'talent acquisition', 'hr'],
      },
    ],
  },
  {
    id: 'education_training',
    name: 'Education & Training',
    description:
      'Student enrollments, class schedules, courses, attendance, and fee collection.',
    aliases: ['academy', 'school', 'coaching', 'learning', 'classes'],
    subcategories: [
      {
        id: 'education_training.tuition_centre',
        categoryId: 'education_training',
        name: 'Tuition centre',
        aliases: ['tutoring', 'coaching center', 'after school'],
      },
      {
        id: 'education_training.language_school',
        categoryId: 'education_training',
        name: 'Language school',
        aliases: ['english institute', 'esl', 'language classes'],
      },
      {
        id: 'education_training.driving_school',
        categoryId: 'education_training',
        name: 'Driving school',
        aliases: ['driving lessons', 'driver education', 'driving instructor'],
      },
      {
        id: 'education_training.music_art',
        categoryId: 'education_training',
        name: 'Music & art classes',
        aliases: ['piano lessons', 'painting class', 'dance academy'],
      },
      {
        id: 'education_training.vocational',
        categoryId: 'education_training',
        name: 'Vocational training',
        aliases: ['trade school', 'skill center', 'bootcamp', 'workshop'],
      },
      {
        id: 'education_training.test_prep',
        categoryId: 'education_training',
        name: 'Test prep',
        aliases: ['ielts', 'sat prep', 'exam coaching'],
      },
      {
        id: 'education_training.online_courses',
        categoryId: 'education_training',
        name: 'Online courses',
        aliases: ['e-learning', 'cohort', 'digital academy'],
      },
      {
        id: 'education_training.daycare',
        categoryId: 'education_training',
        name: 'Daycare & preschool',
        aliases: ['nursery', 'kindergarten', 'childcare', 'montessori'],
      },
    ],
  },
  {
    id: 'fitness_wellness',
    name: 'Fitness & Wellness',
    description:
      'Memberships, class bookings, coaching sessions, and studio check-ins.',
    aliases: ['health club', 'workout', 'wellness studio', 'sport'],
    subcategories: [
      {
        id: 'fitness_wellness.gym',
        categoryId: 'fitness_wellness',
        name: 'Gym',
        aliases: ['fitness center', 'crossfit', 'strength club', 'health club'],
      },
      {
        id: 'fitness_wellness.yoga_pilates',
        categoryId: 'fitness_wellness',
        name: 'Yoga & pilates',
        aliases: ['yoga studio', 'reformer pilates', 'meditation'],
      },
      {
        id: 'fitness_wellness.personal_trainer',
        categoryId: 'fitness_wellness',
        name: 'Personal trainer',
        aliases: ['pt', 'fitness coach', '1-on-1 training'],
      },
      {
        id: 'fitness_wellness.martial_arts',
        categoryId: 'fitness_wellness',
        name: 'Martial arts',
        aliases: ['karate', 'bjj', 'boxing', 'dojo', 'mma'],
      },
      {
        id: 'fitness_wellness.dance_studio',
        categoryId: 'fitness_wellness',
        name: 'Dance studio',
        aliases: ['ballet', 'zumba', 'choreography'],
      },
      {
        id: 'fitness_wellness.sports_academy',
        categoryId: 'fitness_wellness',
        name: 'Sports academy',
        aliases: ['tennis club', 'swimming school', 'football academy'],
      },
      {
        id: 'fitness_wellness.massage_wellness',
        categoryId: 'fitness_wellness',
        name: 'Massage & wellness',
        aliases: [
          'massage therapist',
          'holistic',
          'acupuncture',
          'reflexology',
        ],
      },
    ],
  },
  {
    id: 'events_catering',
    name: 'Events & Catering',
    description:
      'Event bookings, custom menus, equipment schedules, and milestone deposits.',
    aliases: ['party', 'banquet', 'events', 'weddings'],
    subcategories: [
      {
        id: 'events_catering.catering',
        categoryId: 'events_catering',
        name: 'Catering',
        aliases: ['caterer', 'banquet food', 'corporate catering'],
      },
      {
        id: 'events_catering.event_planning',
        categoryId: 'events_catering',
        name: 'Event planning',
        aliases: ['event management', 'conference organizer'],
      },
      {
        id: 'events_catering.wedding_services',
        categoryId: 'events_catering',
        name: 'Wedding services',
        aliases: ['wedding planner', 'bridal events', 'decor'],
      },
      {
        id: 'events_catering.equipment_rental',
        categoryId: 'events_catering',
        name: 'Equipment rental',
        aliases: ['tent rental', 'av rental', 'party hire'],
      },
      {
        id: 'events_catering.venue',
        categoryId: 'events_catering',
        name: 'Venue',
        aliases: ['banquet hall', 'marquee', 'event space'],
      },
      {
        id: 'events_catering.dj_entertainment',
        categoryId: 'events_catering',
        name: 'DJ & entertainment',
        aliases: ['dj', 'live band', 'mc', 'sound lighting'],
      },
      {
        id: 'events_catering.florist',
        categoryId: 'events_catering',
        name: 'Florist',
        aliases: ['flower shop', 'floral design', 'bouquets'],
      },
    ],
  },
  {
    id: 'hospitality',
    name: 'Hospitality & Accommodation',
    description:
      'Room reservations, guest check-ins, folios, and property housekeeping.',
    aliases: ['lodging', 'stays', 'accommodation', 'rooms'],
    subcategories: [
      {
        id: 'hospitality.hotel',
        categoryId: 'hospitality',
        name: 'Hotel',
        aliases: ['boutique hotel', 'motel', 'inn'],
      },
      {
        id: 'hospitality.guesthouse_bnb',
        categoryId: 'hospitality',
        name: 'Guesthouse & BnB',
        aliases: ['bed and breakfast', 'lodge', 'guest house'],
      },
      {
        id: 'hospitality.hostel',
        categoryId: 'hospitality',
        name: 'Hostel',
        aliases: ['backpackers', 'dormitory'],
      },
      {
        id: 'hospitality.serviced_apartments',
        categoryId: 'hospitality',
        name: 'Serviced apartments',
        aliases: ['aparthotel', 'vacation rental', 'short term stay'],
      },
      {
        id: 'hospitality.resort',
        categoryId: 'hospitality',
        name: 'Resort',
        aliases: ['villa resort', 'retreat', 'holiday park'],
      },
      {
        id: 'hospitality.homestay',
        categoryId: 'hospitality',
        name: 'Homestay',
        aliases: ['airbnb host', 'cottage stay'],
      },
    ],
  },
  {
    id: 'real_estate',
    name: 'Real Estate',
    description:
      'Property listings, tenant leases, viewings, commissions, and facility operations.',
    aliases: ['property', 'housing', 'commercial space', 'broker'],
    subcategories: [
      {
        id: 'real_estate.agency_brokerage',
        categoryId: 'real_estate',
        name: 'Agency & brokerage',
        aliases: ['realtor', 'estate agent', 'property sales'],
      },
      {
        id: 'real_estate.property_management',
        categoryId: 'real_estate',
        name: 'Property management',
        aliases: ['hoa', 'building management', 'facility manager'],
      },
      {
        id: 'real_estate.rentals',
        categoryId: 'real_estate',
        name: 'Rentals',
        aliases: ['lettings', 'leasing', 'apartment rentals'],
      },
      {
        id: 'real_estate.developer',
        categoryId: 'real_estate',
        name: 'Developer',
        aliases: ['real estate developer', 'builder', 'housing project'],
      },
      {
        id: 'real_estate.coworking',
        categoryId: 'real_estate',
        name: 'Co-working space',
        aliases: ['shared office', 'hot desk', 'business center'],
      },
    ],
  },
  {
    id: 'pet_services',
    name: 'Pet Services',
    description:
      'Pet appointments, veterinary care, boarding stays, and pet supply retail.',
    aliases: ['animal', 'pets', 'vet', 'dog', 'cat'],
    subcategories: [
      {
        id: 'pet_services.pet_grooming',
        categoryId: 'pet_services',
        name: 'Pet grooming',
        aliases: ['dog groomer', 'pet spa', 'cat grooming'],
      },
      {
        id: 'pet_services.veterinary',
        categoryId: 'pet_services',
        name: 'Veterinary clinic',
        aliases: ['vet', 'animal hospital', 'veterinarian'],
      },
      {
        id: 'pet_services.pet_boarding',
        categoryId: 'pet_services',
        name: 'Pet boarding',
        aliases: ['kennel', 'cattery', 'pet hotel'],
      },
      {
        id: 'pet_services.pet_shop',
        categoryId: 'pet_services',
        name: 'Pet shop',
        aliases: ['pet store', 'pet food', 'pet supplies'],
      },
      {
        id: 'pet_services.dog_training',
        categoryId: 'pet_services',
        name: 'Dog training',
        aliases: ['obedience training', 'pet behaviorist'],
      },
      {
        id: 'pet_services.pet_daycare',
        categoryId: 'pet_services',
        name: 'Pet daycare',
        aliases: ['doggy daycare', 'pet sitting'],
      },
    ],
  },
  {
    id: 'wholesale_distribution',
    name: 'Wholesale & Distribution',
    description:
      'Bulk B2B trade orders, trade credit ledgers, supplier procurement, and dispatch.',
    aliases: ['b2b trade', 'bulk', 'supply chain', 'trading'],
    subcategories: [
      {
        id: 'wholesale_distribution.wholesaler',
        categoryId: 'wholesale_distribution',
        name: 'Wholesaler',
        aliases: ['bulk supplier', 'wholesale trade', 'b2b wholesale'],
      },
      {
        id: 'wholesale_distribution.distributor',
        categoryId: 'wholesale_distribution',
        name: 'Distributor',
        aliases: ['regional distributor', 'stockist', 'dealer'],
      },
      {
        id: 'wholesale_distribution.importer_exporter',
        categoryId: 'wholesale_distribution',
        name: 'Importer & exporter',
        aliases: ['import export', 'trading company', 'international trade'],
      },
      {
        id: 'wholesale_distribution.cash_and_carry',
        categoryId: 'wholesale_distribution',
        name: 'Cash & carry',
        aliases: ['wholesale warehouse', 'bulk mart', 'trade mart'],
      },
      {
        id: 'wholesale_distribution.fmcg',
        categoryId: 'wholesale_distribution',
        name: 'FMCG distribution',
        aliases: ['consumer goods', 'beverage distributor', 'food wholesale'],
      },
      {
        id: 'wholesale_distribution.logistics_courier',
        categoryId: 'wholesale_distribution',
        name: 'Logistics & courier',
        aliases: ['delivery fleet', 'freight', 'last mile', 'courier'],
      },
    ],
  },
  {
    id: 'other',
    name: 'Other Businesses',
    description:
      'Custom or specialized businesses matched to the nearest operating profile.',
    aliases: ['custom', 'general business', 'other'],
    subcategories: [
      {
        id: 'other.custom_general',
        categoryId: 'other',
        name: 'Custom / General Business',
        aliases: [
          'custom business',
          'general',
          'other industry',
          'mixed business',
        ],
      },
    ],
  },
];

// Named vertical subcategories across the 15 industry categories sum to 107,
// plus 1 canonical entry under Other Businesses ("Custom / General Business").
export const ENUMERATED_INDUSTRY_SUBCATEGORY_COUNT = BUSINESS_CATEGORIES.filter(
  (c) => c.id !== 'other',
).reduce((sum, c) => sum + c.subcategories.length, 0);

export function getCategoryById(categoryId: string): CategoryDef | undefined {
  return BUSINESS_CATEGORIES.find((c) => c.id === categoryId);
}

export function getSubcategoryById(
  subcategoryId: string,
): SubcategoryDef | undefined {
  for (const cat of BUSINESS_CATEGORIES) {
    const sub = cat.subcategories.find((s) => s.id === subcategoryId);
    if (sub) return sub;
  }
  return undefined;
}

export function isValidCategorySubcategory(
  categoryId: string,
  subcategoryId: string,
): boolean {
  const cat = getCategoryById(categoryId);
  if (!cat) return false;
  return cat.subcategories.some((s) => s.id === subcategoryId);
}

export interface CategorySearchMatch {
  category: CategoryDef;
  matchedSubcategories: SubcategoryDef[];
  categoryMatched: boolean;
}

export function searchTaxonomy(rawQuery: string): CategorySearchMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return BUSINESS_CATEGORIES.map((category) => ({
      category,
      matchedSubcategories: category.subcategories,
      categoryMatched: true,
    }));
  }

  const results: CategorySearchMatch[] = [];
  for (const category of BUSINESS_CATEGORIES) {
    const categoryMatched =
      category.name.toLowerCase().includes(q) ||
      category.description.toLowerCase().includes(q) ||
      category.aliases.some((a) => a.toLowerCase().includes(q));

    const matchedSubcategories = category.subcategories.filter(
      (sub) =>
        sub.name.toLowerCase().includes(q) ||
        sub.aliases.some((a) => a.toLowerCase().includes(q)),
    );

    if (categoryMatched || matchedSubcategories.length > 0) {
      results.push({
        category,
        matchedSubcategories:
          matchedSubcategories.length > 0
            ? matchedSubcategories
            : category.subcategories,
        categoryMatched,
      });
    }
  }
  return results;
}
