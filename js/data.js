/* ============================================================================
   Nyumba Motors — Domain Data (Vehicles, Genuine Parts, VIN Fitment, Yard Desk)
   Classic script (file:// safe). Exposes window.NyumbaData.
   ============================================================================ */
(function (global) {
    'use strict';

    /** Crisp inline SVG technical blueprints for parts (always sharp, zero broken imgs). */
    function partSchematicSvg(kind, accent = '#6366f1') {
        const drawings = {
            brake: `
                <circle cx="90" cy="60" r="40" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.9"/>
                <circle cx="90" cy="60" r="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.5"/>
                <circle cx="90" cy="60" r="10" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="1.8"/>
                <circle cx="90" cy="42" r="3" fill="currentColor" opacity="0.65"/>
                <circle cx="106" cy="51" r="3" fill="currentColor" opacity="0.65"/>
                <circle cx="106" cy="69" r="3" fill="currentColor" opacity="0.65"/>
                <circle cx="90" cy="78" r="3" fill="currentColor" opacity="0.65"/>
                <circle cx="74" cy="69" r="3" fill="currentColor" opacity="0.65"/>
                <circle cx="74" cy="51" r="3" fill="currentColor" opacity="0.65"/>
                <path d="M122 30 A 44 44 0 0 1 132 76 L 118 72 A 30 30 0 0 0 112 40 Z" fill="${accent}" fill-opacity="0.28" stroke="${accent}" stroke-width="1.8"/>`,
            filter: `
                <rect x="64" y="22" width="52" height="76" rx="8" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-width="2.2"/>
                <line x1="64" y1="36" x2="116" y2="36" stroke="${accent}" stroke-width="1.6"/>
                <path d="M74 36 L74 88 M82 36 L82 88 M90 36 L90 88 M98 36 L98 88 M106 36 L106 88" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>
                <rect x="74" y="16" width="32" height="6" rx="2" fill="currentColor" opacity="0.35"/>`,
            shock: `
                <rect x="83" y="14" width="14" height="22" rx="3" fill="currentColor" opacity="0.35"/>
                <path d="M72 34 L108 42 L72 52 L108 62 L72 72 L108 82 L72 90" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="84" y="34" width="12" height="72" rx="2" fill="${accent}" fill-opacity="0.2" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>
                <circle cx="90" cy="108" r="6" fill="none" stroke="${accent}" stroke-width="2"/>`,
            belt: `
                <circle cx="62" cy="60" r="22" fill="none" stroke="${accent}" stroke-width="2.2"/>
                <circle cx="120" cy="46" r="14" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.65"/>
                <circle cx="116" cy="82" r="10" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.65"/>
                <path d="M56 39 L120 32 A 14 14 0 0 1 134 46 L 126 84 A 10 10 0 0 1 112 91 L 56 81 A 22 22 0 0 1 56 39 Z" fill="none" stroke="${accent}" stroke-width="2.5" stroke-dasharray="6 3"/>`,
            light: `
                <path d="M40 72 Q 52 34 114 32 L 138 56 Q 124 84 62 84 Z" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.2"/>
                <circle cx="84" cy="59" r="14" fill="${accent}" fill-opacity="0.28" stroke="#ffffff" stroke-width="1.6"/>
                <line x1="112" y1="45" x2="128" y2="57" stroke="currentColor" stroke-width="2" opacity="0.6"/>
                <line x1="106" y1="54" x2="124" y2="66" stroke="currentColor" stroke-width="1.6" opacity="0.45"/>`,
            rack: `
                <rect x="34" y="54" width="112" height="12" rx="4" fill="${accent}" fill-opacity="0.2" stroke="${accent}" stroke-width="2"/>
                <rect x="26" y="48" width="14" height="24" rx="3" fill="currentColor" opacity="0.4"/>
                <rect x="140" y="48" width="14" height="24" rx="3" fill="currentColor" opacity="0.4"/>
                <path d="M62 32 L78 54 M118 32 L102 54" stroke="currentColor" stroke-width="2" opacity="0.55"/>
                <circle cx="90" cy="60" r="10" fill="${accent}" fill-opacity="0.35" stroke="${accent}" stroke-width="1.8"/>`,
            kit: `
                <rect x="44" y="34" width="92" height="60" rx="8" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-width="2.2"/>
                <path d="M72 34 L72 24 L108 24 L108 34" fill="none" stroke="${accent}" stroke-width="2.2"/>
                <circle cx="72" cy="64" r="12" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.6"/>
                <rect x="96" y="52" width="24" height="24" rx="4" fill="${accent}" fill-opacity="0.3" stroke="${accent}" stroke-width="1.6"/>
                <line x1="44" y1="48" x2="136" y2="48" stroke="currentColor" stroke-width="1.2" opacity="0.3"/>`,
            plug: `
                <rect x="82" y="16" width="16" height="16" rx="2" fill="currentColor" opacity="0.4"/>
                <rect x="76" y="32" width="28" height="28" rx="4" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="2"/>
                <line x1="76" y1="40" x2="104" y2="40" stroke="currentColor" stroke-width="1.4" opacity="0.5"/>
                <line x1="76" y1="48" x2="104" y2="48" stroke="currentColor" stroke-width="1.4" opacity="0.5"/>
                <rect x="72" y="60" width="36" height="14" rx="2" fill="currentColor" opacity="0.35"/>
                <rect x="80" y="74" width="20" height="20" rx="2" fill="none" stroke="${accent}" stroke-width="2"/>
                <path d="M88 94 L88 104 M92 104 L98 98" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`
        };

        return `<svg viewBox="0 0 180 120" class="part-schematic-svg" role="img" aria-label="Technical schematic">
            <defs>
                <pattern id="bp-${kind}" width="16" height="16" patternUnits="userSpaceOnUse">
                    <path d="M 16 0 L 0 0 0 16" fill="none" stroke="currentColor" stroke-width="0.4" opacity="0.12"/>
                </pattern>
            </defs>
            <rect width="180" height="120" fill="url(#bp-${kind})"/>
            ${drawings[kind] || drawings.kit}
        </svg>`;
    }

    const specialists = [
        { name: 'Samuel Mwangi', role: 'Lead Toyota Specialist', initials: 'SM', bg: 'linear-gradient(135deg,#4f46e5,#6366f1)' },
        { name: 'Faith Wanjiku', role: 'OEM Parts Advisor', initials: 'FW', bg: 'linear-gradient(135deg,#7c3aed,#a855f7)' },
        { name: 'Brian Otieno', role: 'Master Technician', initials: 'BO', bg: 'linear-gradient(135deg,#0284c7,#3b82f6)' },
        { name: 'Amina Hassan', role: 'Import & Logbook Desk', initials: 'AH', bg: 'linear-gradient(135deg,#059669,#10b981)' }
    ];

    const buyerReviews = [
        { name: 'David Kamau', role: 'Bought 2020 Harrier · 5.0★', initials: 'DK', bg: 'linear-gradient(135deg,#4f46e5,#818cf8)' },
        { name: 'Grace Njeri', role: 'Ordered Brake Kit · 5.0★', initials: 'GN', bg: 'linear-gradient(135deg,#9333ea,#c084fc)' },
        { name: 'Kevin Kipchoge', role: 'Bought 2019 Forester · 4.9★', initials: 'KK', bg: 'linear-gradient(135deg,#0f766e,#14b8a6)' },
        { name: 'Mercy Achieng', role: 'Verified Workshop Client · 5.0★', initials: 'MA', bg: 'linear-gradient(135deg,#be123c,#fb7185)' },
        { name: 'Joseph Mutua', role: 'Repeat Fleet Buyer · 5.0★', initials: 'JM', bg: 'linear-gradient(135deg,#b45309,#f59e0b)' }
    ];

    const supplierBrands = {
        toyota: [
            { name: 'Toyota Genuine', role: 'OEM Japan', initials: 'TG', bg: 'linear-gradient(135deg,#dc2626,#ef4444)' },
            { name: 'Denso', role: 'Tier-1 Ignition/Cooling', initials: 'DN', bg: 'linear-gradient(135deg,#1d4ed8,#3b82f6)' },
            { name: 'Aisin', role: 'Drivetrain OEM', initials: 'AI', bg: 'linear-gradient(135deg,#4f46e5,#6366f1)' }
        ],
        brakes: [
            { name: 'Advics', role: 'OEM Brake Systems', initials: 'AD', bg: 'linear-gradient(135deg,#0f766e,#14b8a6)' },
            { name: 'Brembo', role: 'Performance Ceramic', initials: 'BR', bg: 'linear-gradient(135deg,#dc2626,#f87171)' },
            { name: 'Akebono', role: 'Low-Dust Pads', initials: 'AK', bg: 'linear-gradient(135deg,#334155,#64748b)' }
        ],
        suspension: [
            { name: 'KYB', role: 'Gas-A-Just Shocks', initials: 'KY', bg: 'linear-gradient(135deg,#7c3aed,#8b5cf6)' },
            { name: '555 Sankei', role: 'Made in Japan', initials: '55', bg: 'linear-gradient(135deg,#b45309,#f59e0b)' },
            { name: 'Subaru Genuine', role: 'OEM AWD Spec', initials: 'SB', bg: 'linear-gradient(135deg,#1e40af,#3b82f6)' }
        ]
    };

    const cars = [
        {
            id: 1,
            stockCode: 'NM-2401',
            vin: 'JTDKBRFU9J3064821',
            make: 'Toyota',
            model: 'Corolla',
            year: 2019,
            price: 850000,
            mileageNum: 85000,
            mileage: '85,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '1.6L',
            condition: 'Used',
            inStock: true,
            warranty: true,
            grade: '4.5 B',
            origin: 'Japan Import',
            image: 'https://images.unsplash.com/photo-1623869675781-80aa31012a5a?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'Front ¾ Profile', note: 'Pearl White · Alloy Wheels', url: 'https://images.unsplash.com/photo-1623869675781-80aa31012a5a?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'Cabin & Dash', note: 'Dual-Zone AC · Push Start', url: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'Engine Bay', note: '1ZR-FE 1.6L · Inspected', kind: 'kit' }
            ],
            description: 'Elegantly refined Toyota Corolla with exceptional fuel economy. Perfect blend of comfort and reliability for Kenyan roads.',
            team: [specialists[0], specialists[3]]
        },
        {
            id: 2,
            stockCode: 'NM-2402',
            vin: 'JN8AT2MT4JW312456',
            make: 'Nissan',
            model: 'X-Trail',
            year: 2018,
            price: 950000,
            mileageNum: 72000,
            mileage: '72,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '2.0L',
            condition: 'Used',
            inStock: true,
            warranty: true,
            grade: '4.0 B',
            origin: 'Japan Import',
            image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'Exterior Stance', note: 'Intelligent 4WD · 7-Seater', url: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'Suspension Check', note: 'KYB Struts Verified', kind: 'shock' },
                { label: 'Brake System', note: '88% Pad Life Remaining', kind: 'brake' }
            ],
            description: 'Versatile 7-seater SUV with intelligent 4WD. Spacious interior perfect for family adventures across Kenya.',
            team: [specialists[1], specialists[2]]
        },
        {
            id: 3,
            stockCode: 'NM-2403',
            vin: '4T3BF1FK9LU891234',
            make: 'Toyota',
            model: 'Harrier',
            year: 2020,
            price: 1450000,
            mileageNum: 45000,
            mileage: '45,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '2.0L',
            condition: 'Refurbished',
            inStock: true,
            warranty: true,
            grade: '4.5 A',
            origin: 'Japan Import',
            image: 'https://images.unsplash.com/photo-1542362567-b07e54358753?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'Signature Exterior', note: 'Obsidian Metallic · LED Matrix', url: 'https://images.unsplash.com/photo-1542362567-b07e54358753?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'LED Headlamp Unit', note: 'OEM Koito Adaptive', kind: 'light' },
                { label: 'Service Kit Ready', note: 'Full 50k Service Included', kind: 'kit' }
            ],
            description: 'Luxurious mid-size SUV with premium leather interior, advanced safety features, and sophisticated styling.',
            team: [specialists[0], specialists[1], specialists[3]]
        },
        {
            id: 4,
            stockCode: 'NM-2404',
            vin: 'JHMGD38507S019822',
            make: 'Honda',
            model: 'Fit',
            year: 2017,
            price: 650000,
            mileageNum: 68000,
            mileage: '68,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '1.3L',
            condition: 'Used',
            inStock: true,
            warranty: false,
            grade: '4.0 C',
            origin: 'Japan Import',
            image: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'Urban Compact', note: 'Magic Seats · Econ Mode', url: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'CVT Inspection', note: 'Fluid Serviced at Yard', kind: 'filter' }
            ],
            description: 'Compact yet surprisingly spacious. Outstanding fuel efficiency makes it ideal for Nairobi\'s urban environment.',
            team: [specialists[2], specialists[3]]
        },
        {
            id: 5,
            stockCode: 'NM-2405',
            vin: 'JM1DJ5FE2J0418273',
            make: 'Mazda',
            model: 'Demio',
            year: 2018,
            price: 720000,
            mileageNum: 62000,
            mileage: '62,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '1.3L',
            condition: 'Used',
            inStock: false,
            warranty: true,
            grade: '4.5 B',
            origin: 'In Transit · Mombasa',
            image: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'KODO Profile', note: 'SkyActiv-G 1.3L', url: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'Steering Rack Spec', note: 'Zero Play · Verified', kind: 'rack' }
            ],
            description: 'Sporty hatchback with KODO design language. Engaging driving dynamics with remarkable fuel economy.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 6,
            stockCode: 'NM-2406',
            vin: 'JF2SJADC5KH420918',
            make: 'Subaru',
            model: 'Forester',
            year: 2019,
            price: 1200000,
            mileageNum: 55000,
            mileage: '55,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '2.0L',
            condition: 'Refurbished',
            inStock: true,
            warranty: true,
            grade: '4.5 A',
            origin: 'Japan Import',
            image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
            gallery: [
                { label: 'AWD Touring View', note: 'Symmetrical AWD · X-Mode', url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80' },
                { label: 'Boxer Belt Assembly', note: 'New Gates Serpentine', kind: 'belt' },
                { label: 'Coilover Strut Set', note: 'Heavy-Duty Kenyan Spec', kind: 'shock' }
            ],
            description: 'Legendary Symmetrical AWD capability. Rugged, reliable, and ready for any adventure on Kenyan terrain.',
            team: [specialists[0], specialists[2]]
        }
    ];

    const parts = [
        {
            id: 'P-101',
            oem: '04465-42190',
            name: 'Front Ceramic Brake Pad & Rotor Kit',
            category: 'Service Kits',
            condition: 'New',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 14,
            price: 18500,
            highValue: false,
            fits: ['Toyota Harrier', 'Toyota Corolla'],
            schema: 'brake',
            suppliers: supplierBrands.brakes,
            warrantyTerms: '24-month / 40,000 km anti-squeal & warp warranty.',
            delivery: 'Same-day Nairobi courier · 24h nationwide G4S.',
            featured: true,
            description: 'Low-dust ceramic pads paired with zinc-coated vented rotors engineered for high-altitude descents.'
        },
        {
            id: 'P-102',
            oem: '90915-YZZF2',
            name: 'OEM Oil, Air & Cabin Filter Trio',
            category: 'Service Kits',
            condition: 'New',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 38,
            price: 6800,
            highValue: false,
            fits: ['Toyota Corolla', 'Toyota Harrier'],
            schema: 'filter',
            suppliers: supplierBrands.toyota,
            warrantyTerms: '12-month seal integrity guarantee.',
            delivery: 'Pickup ready in Westlands Bay B2.',
            featured: true,
            description: 'Complete 10,000 km filtration bundle with genuine drain washer and activated-carbon cabin filter.'
        },
        {
            id: 'P-103',
            oem: 'E4302-4BA0A',
            name: 'KYB Gas-A-Just Heavy Duty Strut Pair',
            category: 'Parts',
            condition: 'New',
            oemType: 'Aftermarket',
            inStock: true,
            warranty: true,
            stockCount: 6,
            price: 34500,
            highValue: false,
            fits: ['Nissan X-Trail', 'Subaru Forester'],
            schema: 'shock',
            suppliers: supplierBrands.suspension,
            warrantyTerms: '18-month damping performance warranty.',
            delivery: 'Next-day dispatch across Kenya.',
            featured: true,
            description: 'Monotube nitrogen-charged dampers tuned specifically for corrugated upcountry roads and full loads.'
        },
        {
            id: 'P-104',
            oem: '13568-29025',
            name: 'Timing Belt & Water Pump Master Kit',
            category: 'Service Kits',
            condition: 'New',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 3,
            price: 54000,
            highValue: true,
            fits: ['Subaru Forester', 'Toyota Harrier'],
            schema: 'belt',
            suppliers: supplierBrands.toyota,
            warrantyTerms: '36-month / 60,000 km workshop-installed warranty.',
            delivery: 'Insured courier or direct bay installation.',
            featured: true,
            description: 'Complete belt, tensioner, idler rollers, and Aisin aluminum water pump assembly.'
        },
        {
            id: 'P-105',
            oem: '81110-48A60',
            name: 'Adaptive LED Matrix Headlamp Assembly',
            category: 'Accessories',
            condition: 'Refurbished',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 2,
            price: 68000,
            highValue: true,
            fits: ['Toyota Harrier'],
            schema: 'light',
            suppliers: supplierBrands.toyota,
            warrantyTerms: '12-month ballast & moisture-seal warranty.',
            delivery: 'Fragile crate delivery · Insured.',
            featured: true,
            description: 'Professionally restored Koito LED projector unit with UV-cured polycarbonate lens.'
        },
        {
            id: 'P-106',
            oem: '45510-12470',
            name: 'Electric Power Steering Rack Assembly',
            category: 'Parts',
            condition: 'Refurbished',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 4,
            price: 58500,
            highValue: true,
            fits: ['Toyota Corolla', 'Mazda Demio'],
            schema: 'rack',
            suppliers: supplierBrands.suspension,
            warrantyTerms: '12-month zero-leak & torque-sensor warranty.',
            delivery: 'Westlands workshop install slot available.',
            featured: false,
            description: 'Bench-calibrated EPS rack with fresh inner tie rods, boots, and grease pack.'
        },
        {
            id: 'P-107',
            oem: '90919-01275',
            name: 'Denso Iridium Long-Life Spark Plug Set (×4)',
            category: 'Parts',
            condition: 'New',
            oemType: 'OEM',
            inStock: true,
            warranty: false,
            stockCount: 29,
            price: 9200,
            highValue: false,
            fits: ['Toyota Corolla', 'Honda Fit', 'Mazda Demio'],
            schema: 'plug',
            suppliers: supplierBrands.toyota,
            warrantyTerms: '30-day authenticity & defect replacement.',
            delivery: 'Same-day Nairobi rider delivery.',
            featured: false,
            description: '0.4mm iridium center electrode plugs delivering crisp cold starts and optimal fuel burn.'
        },
        {
            id: 'P-108',
            oem: 'KE900-90042',
            name: 'All-Weather Trunk Liner & Roof Crossbar Set',
            category: 'Accessories',
            condition: 'Used',
            oemType: 'Aftermarket',
            inStock: false,
            warranty: false,
            stockCount: 0,
            price: 16400,
            highValue: false,
            fits: ['Nissan X-Trail', 'Subaru Forester'],
            schema: 'kit',
            suppliers: supplierBrands.suspension,
            warrantyTerms: 'Inspected grade A used accessory.',
            delivery: 'Restocking in 5 business days.',
            featured: false,
            description: 'Molded TPE cargo tray plus lockable anodized aluminum touring crossbars.'
        },
        {
            id: 'P-109',
            oem: '22401-1KT1B',
            name: 'CVT Fluid & Pan Gasket Service Pack',
            category: 'Service Kits',
            condition: 'New',
            oemType: 'OEM',
            inStock: true,
            warranty: true,
            stockCount: 11,
            price: 14900,
            highValue: false,
            fits: ['Nissan X-Trail', 'Honda Fit'],
            schema: 'filter',
            suppliers: supplierBrands.toyota,
            warrantyTerms: '12-month factory-sealed formulation.',
            delivery: 'Same-day pickup or workshop flush.',
            featured: false,
            description: '4L NS-3 / HMMF equivalent synthetic transmission fluid with magnet pan gasket and strainer.'
        }
    ];

    const vinDatabase = {
        'JTDKBRFU9J3064821': {
            vehicle: '2019 Toyota Corolla 1.6L (1ZR-FE)',
            chassis: 'ZRE172R · RHD Japan',
            plant: 'Takaoka Assembly, JP',
            matchRate: '100%',
            partIds: ['P-101', 'P-102', 'P-106', 'P-107']
        },
        'JN8AT2MT4JW312456': {
            vehicle: '2018 Nissan X-Trail 2.0L 4WD (MR20DD)',
            chassis: 'NT32 · Intelligent AWD',
            plant: 'Kyushu Plant, JP',
            matchRate: '100%',
            partIds: ['P-103', 'P-108', 'P-109']
        },
        '4T3BF1FK9LU891234': {
            vehicle: '2020 Toyota Harrier 2.0L (3ZR-FAE)',
            chassis: 'ZSU60W · Elegance Trim',
            plant: 'Takaoka Assembly, JP',
            matchRate: '100%',
            partIds: ['P-101', 'P-102', 'P-104', 'P-105']
        },
        'JF2SJADC5KH420918': {
            vehicle: '2019 Subaru Forester 2.0L (FB20)',
            chassis: 'SJ5 · Symmetrical AWD',
            plant: 'Gunma Yajima, JP',
            matchRate: '100%',
            partIds: ['P-103', 'P-104', 'P-108']
        }
    };

    const initialBuildList = [
        { id: 'B-1', title: 'Timing Belt & Water Pump Master Kit', oem: '13568-29025', stage: 'Bay 2 · Install Step 1', price: 54000, highValue: true },
        { id: 'B-2', title: 'KYB Gas-A-Just Heavy Duty Strut Pair', oem: 'E4302-4BA0A', stage: 'Alignment Bench', price: 34500, highValue: false },
        { id: 'B-3', title: 'Front Ceramic Brake Pad & Rotor Kit', oem: '04465-42190', stage: 'Brake Dyno Check', price: 18500, highValue: false },
        { id: 'B-4', title: 'OEM Oil, Air & Cabin Filter Trio', oem: '90915-YZZF2', stage: 'Final Inspection', price: 6800, highValue: false }
    ];

    const initialPickQueue = [
        { id: 'Q-1', title: 'Harrier LED Headlamp Assembly', bin: 'Aisle C · Rack 04', qty: 1, priority: 'Urgent', orderRef: 'ORD-8821' },
        { id: 'Q-2', title: 'Corolla Front Brake Pad Kit', bin: 'Aisle A · Rack 12', qty: 2, priority: 'Standard', orderRef: 'ORD-8824' },
        { id: 'Q-3', title: 'X-Trail CVT Service Pack', bin: 'Aisle B · Rack 07', qty: 1, priority: 'Same-Day', orderRef: 'ORD-8827' },
        { id: 'Q-4', title: 'Denso Iridium Spark Plug Set', bin: 'Aisle D · Drawer 02', qty: 3, priority: 'Standard', orderRef: 'ORD-8829' }
    ];

    const initialPriorityJobs = [
        { id: 'J-1', title: 'NM-2403 Harrier · Pre-Delivery Service', assignee: specialists[0], status: 'In Bay 1', eta: 'Today 16:00' },
        { id: 'J-2', title: 'Fleet Quote #QT-409 · 6× Corolla Pads', assignee: specialists[1], status: 'Awaiting Approval', eta: 'Today 17:30' },
        { id: 'J-3', title: 'NM-2406 Forester · NTSA Logbook Transfer', assignee: specialists[3], status: 'Docs Verified', eta: 'Tomorrow 10:00' }
    ];

    const initialOrders = [
        {
            id: 'ORD-8821',
            customer: 'David Kamau',
            summary: 'Adaptive LED Headlamp + 50k Service Kit',
            vehicle: '2020 Toyota Harrier',
            total: 93300,
            status: 'Packed',
            date: '21 Dec 2026',
            highValue: true,
            team: [specialists[0], specialists[1]]
        },
        {
            id: 'ORD-8824',
            customer: 'Mercy Achieng',
            summary: 'Front Ceramic Brake Kit (×2)',
            vehicle: '2019 Toyota Corolla',
            total: 37000,
            status: 'Awaiting Pickup',
            date: '21 Dec 2026',
            highValue: false,
            team: [specialists[2]]
        },
        {
            id: 'ORD-8827',
            customer: 'Westlands Fleet Ltd',
            summary: 'EPS Steering Rack + Alignment',
            vehicle: '2018 Mazda Demio',
            total: 63500,
            status: 'In Workshop',
            date: '20 Dec 2026',
            highValue: true,
            team: [specialists[1], specialists[2]]
        }
    ];

    const initialQuoteRequests = [
        { id: 'QT-409', client: 'Rift Valley Logistics', items: '3× KYB Strut Pairs · 3× Filter Trios', total: 123900, status: 'Pending Review', highValue: true, team: [specialists[1], specialists[3]] },
        { id: 'QT-412', client: 'Grace Njeri', items: 'CVT Fluid & Pan Gasket Pack', total: 14900, status: 'Quoted', highValue: false, team: [specialists[2]] }
    ];

    const initialArchivedInquiries = [
        { id: 'ARC-101', client: 'Peter Omondi', subject: '2017 Honda Fit trade-in appraisal', date: '14 Dec 2026' },
        { id: 'ARC-102', client: 'Kilimani Auto Spa', subject: 'Bulk wiper blade & cabin filter quote', date: '11 Dec 2026' },
        { id: 'ARC-103', client: 'Hannah Wambui', subject: 'Mombasa road carrier quote (Harrier)', date: '08 Dec 2026' }
    ];

    global.NyumbaData = {
        partSchematicSvg,
        specialists,
        buyerReviews,
        cars,
        parts,
        vinDatabase,
        initialBuildList,
        initialPickQueue,
        initialPriorityJobs,
        initialOrders,
        initialQuoteRequests,
        initialArchivedInquiries
    };
})(window);
