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

    const cars = [
        {
            id: 1,
            stockCode: 'NM-2401',
            vin: '',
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
            modelCode: 'E210',
            image: 'images/toyota-corolla-e210.jpg',
            gallery: [
                { label: 'Front ¾ Profile', note: 'Toyota Corolla E210 reference image', url: 'images/toyota-corolla-e210.jpg' },
                { label: 'Engine Bay', note: '1ZR-FE 1.6L · Inspected', kind: 'kit' }
            ],
            description: 'Elegantly refined Toyota Corolla with exceptional fuel economy. Perfect blend of comfort and reliability for Kenyan roads.',
            team: [specialists[0], specialists[3]]
        },
        {
            id: 2,
            stockCode: 'NM-2402',
            vin: '',
            make: 'Nissan',
            model: 'X-Trail',
            year: 2022,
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
            modelCode: 'T33',
            image: 'images/nissan-xtrail-t33.jpg',
            gallery: [
                { label: 'Exterior Stance', note: 'Nissan X-Trail T33 reference image', url: 'images/nissan-xtrail-t33.jpg' },
                { label: 'Suspension Check', note: 'KYB Struts Verified', kind: 'shock' },
                { label: 'Brake System', note: '88% Pad Life Remaining', kind: 'brake' }
            ],
            description: 'Versatile 7-seater SUV with intelligent 4WD. Spacious interior perfect for family adventures across Kenya.',
            team: [specialists[1], specialists[2]]
        },
        {
            id: 3,
            stockCode: 'NM-2403',
            vin: '',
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
            modelCode: 'XU80',
            image: 'images/toyota-harrier-xu80.jpg',
            gallery: [
                { label: 'Signature Exterior', note: 'Toyota Harrier XU80 reference image', url: 'images/toyota-harrier-xu80.jpg' },
                { label: 'LED Headlamp Unit', note: 'OEM Koito Adaptive', kind: 'light' },
                { label: 'Service Kit Ready', note: 'Full 50k Service Included', kind: 'kit' }
            ],
            description: 'Luxurious mid-size SUV with premium leather interior, advanced safety features, and sophisticated styling.',
            team: [specialists[0], specialists[1], specialists[3]]
        },
        {
            id: 4,
            stockCode: 'NM-2404',
            vin: '',
            make: 'Honda',
            model: 'Fit',
            year: 2020,
            price: 650000,
            mileageNum: 68000,
            mileage: '68,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '1.5L',
            condition: 'Used',
            inStock: true,
            warranty: false,
            grade: '4.0 C',
            origin: 'Japan Import',
            modelCode: 'GR3',
            image: 'images/honda-fit-gr3.jpg',
            gallery: [
                { label: 'Urban Compact', note: 'Honda Fit GR3 reference image', url: 'images/honda-fit-gr3.jpg' },
                { label: 'CVT Inspection', note: 'Fluid Serviced at Yard', kind: 'filter' }
            ],
            description: 'Compact yet surprisingly spacious. Outstanding fuel efficiency makes it ideal for Nairobi\'s urban environment.',
            team: [specialists[2], specialists[3]]
        },
        {
            id: 5,
            stockCode: 'NM-2405',
            vin: '',
            make: 'Mazda',
            model: 'Mazda3',
            year: 2020,
            price: 720000,
            mileageNum: 62000,
            mileage: '62,000 km',
            transmission: 'Automatic',
            fuel: 'Petrol',
            engine: '2.0L',
            condition: 'Used',
            inStock: false,
            warranty: true,
            grade: '4.5 B',
            origin: 'In Transit · Mombasa',
            modelCode: 'BP',
            image: 'images/mazda3-bp.jpg',
            gallery: [
                { label: 'KODO Profile', note: 'Mazda3 BP reference image', url: 'images/mazda3-bp.jpg' },
                { label: 'Steering Rack Spec', note: 'Zero Play · Verified', kind: 'rack' }
            ],
            description: 'Sporty hatchback with KODO design language. Engaging driving dynamics with remarkable fuel economy.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 6,
            stockCode: 'NM-2406',
            vin: '',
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
            modelCode: 'SK5',
            image: 'images/subaru-forester-sk5.jpg',
            gallery: [
                { label: 'AWD Touring View', note: 'Subaru Forester SK reference image', url: 'images/subaru-forester-sk5.jpg' },
                { label: 'Boxer Belt Assembly', note: 'New Gates Serpentine', kind: 'belt' },
                { label: 'Coilover Strut Set', note: 'Heavy-Duty Kenyan Spec', kind: 'shock' }
            ],
            description: 'Legendary Symmetrical AWD capability. Rugged, reliable, and ready for any adventure on Kenyan terrain.',
            team: [specialists[0], specialists[2]]
        },
        {
            id: 7, stockCode: 'NM-2407', vin: '', make: 'Toyota', model: 'Land Cruiser Prado', modelCode: 'J250', year: 2024,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol', engine: '2.8L',
            condition: 'New Generation', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'J250',
            origin: 'Japan Import · Request listing', image: 'images/toyota-prado-j250.jpg',
            gallery: [{ label: 'Exterior', note: 'Toyota Land Cruiser Prado J250 reference image', url: 'images/toyota-prado-j250.jpg' }],
            description: '2024-generation Toyota Land Cruiser Prado J250. Price, mileage, grade, and local availability are confirmed for each specific vehicle.',
            team: [specialists[0], specialists[3]]
        },
        {
            id: 8, stockCode: 'NM-2408', vin: '', make: 'Toyota', model: 'RAV4', modelCode: 'XA50', year: 2022,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol / Hybrid', engine: '2.0L / Hybrid',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'XA50',
            origin: 'Japan Import · Request listing', image: 'images/toyota-rav4-xa50.jpg',
            gallery: [{ label: 'Exterior', note: 'Toyota RAV4 XA50 reference image', url: 'images/toyota-rav4-xa50.jpg' }],
            description: '2022-generation Toyota RAV4 XA50. Exact grade, powertrain, price, and local availability are confirmed per vehicle.',
            team: [specialists[0], specialists[3]]
        },
        {
            id: 9, stockCode: 'NM-2409', vin: '', make: 'Lexus', model: 'RX 350', modelCode: 'RX', year: 2023,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol', engine: '2.4L Turbo',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'RX',
            origin: 'Japan Import · Request listing', image: 'images/lexus-rx350-al30.jpg',
            gallery: [{ label: 'Exterior', note: 'Lexus RX 350 reference image', url: 'images/lexus-rx350-al30.jpg' }],
            description: '2023-generation Lexus RX 350. Vehicle grade, powertrain, price, and local availability are confirmed per listing.',
            team: [specialists[0], specialists[3]]
        },
        {
            id: 10, stockCode: 'NM-2410', vin: '', make: 'Mercedes-Benz', model: 'C 200', modelCode: 'W206', year: 2022,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol', engine: '1.5L Turbo',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'W206',
            origin: 'Import · Request listing', image: 'images/mercedes-c200-w206.jpg',
            gallery: [{ label: 'Exterior', note: 'Mercedes-Benz C 200 W206 reference image', url: 'images/mercedes-c200-w206.jpg' }],
            description: '2022-generation Mercedes-Benz C 200 W206. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 11, stockCode: 'NM-2411', vin: '', make: 'Mercedes-Benz', model: 'GLC', modelCode: 'X254', year: 2023,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol / Diesel', engine: '2.0L',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'X254',
            origin: 'Import · Request listing', image: 'images/mercedes-glc-x254.jpg',
            gallery: [{ label: 'Exterior', note: 'Mercedes-Benz GLC X254 reference image', url: 'images/mercedes-glc-x254.jpg' }],
            description: '2023-generation Mercedes-Benz GLC X254. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 12, stockCode: 'NM-2412', vin: '', make: 'Audi', model: 'Q5', modelCode: 'FY facelift', year: 2021,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol', engine: '2.0L TFSI',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'FY',
            origin: 'Import · Request listing', image: 'images/audi-q5-fy-fl.jpg',
            gallery: [{ label: 'Exterior', note: 'Audi Q5 FY reference image', url: 'images/audi-q5-fy-fl.jpg' }],
            description: '2021-generation Audi Q5 FY facelift. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 13, stockCode: 'NM-2413', vin: '', make: 'BMW', model: '330i', modelCode: 'G20 LCI', year: 2023,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol', engine: '2.0L Turbo',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'G20 LCI',
            origin: 'Import · Request listing', image: 'images/bmw-330i-g20-lci.jpg',
            gallery: [{ label: 'Exterior', note: 'BMW 330i G20 LCI reference image', url: 'images/bmw-330i-g20-lci.jpg' }],
            description: '2023-generation BMW 330i G20 LCI. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 14, stockCode: 'NM-2414', vin: '', make: 'BMW', model: 'X3', modelCode: 'G01 LCI', year: 2022,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol / Diesel', engine: '2.0L',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'G01 LCI',
            origin: 'Import · Request listing', image: 'images/bmw-x3-g01-lci.jpg',
            gallery: [{ label: 'Exterior', note: 'BMW X3 G01 LCI reference image', url: 'images/bmw-x3-g01-lci.jpg' }],
            description: '2022-generation BMW X3 G01 LCI. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 15, stockCode: 'NM-2415', vin: '', make: 'Land Rover', model: 'Range Rover', modelCode: 'L460', year: 2023,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol / Diesel', engine: '3.0L',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'L460',
            origin: 'Import · Request listing', image: 'images/rangerover-l460.jpg',
            gallery: [{ label: 'Exterior', note: 'Range Rover L460 reference image', url: 'images/rangerover-l460.jpg' }],
            description: '2023-generation Range Rover L460. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        },
        {
            id: 16, stockCode: 'NM-2416', vin: '', make: 'Volkswagen', model: 'Tiguan', modelCode: 'MK2 facelift', year: 2022,
            price: 0, priceOnRequest: true, mileageNum: 0, mileage: 'Verify on inspection', transmission: 'Automatic', fuel: 'Petrol / Diesel', engine: '2.0L',
            condition: 'Used', inStock: false, availabilityLabel: 'Availability on request', warranty: false, grade: 'MK2 FL',
            origin: 'Import · Request listing', image: 'images/vw-tiguan-mk2-fl.jpg',
            gallery: [{ label: 'Exterior', note: 'Volkswagen Tiguan MK2 facelift reference image', url: 'images/vw-tiguan-mk2-fl.jpg' }],
            description: '2022-generation Volkswagen Tiguan MK2 facelift. Exact trim, engine, price, and local availability are confirmed per vehicle.',
            team: [specialists[1], specialists[3]]
        }
    ];

    const oemMakes = [
        { make: 'Toyota', slug: 'toyota', supplier: 'Toyota Genuine Parts', initials: 'TG', color: '#dc2626', models: ['Toyota Corolla', 'Toyota Harrier', 'Toyota Land Cruiser Prado', 'Toyota RAV4'] },
        { make: 'Nissan', slug: 'nissan', supplier: 'Nissan Genuine Parts', initials: 'NG', color: '#b91c1c', models: ['Nissan X-Trail'] },
        { make: 'Honda', slug: 'honda', supplier: 'Honda Genuine Parts', initials: 'HG', color: '#991b1b', models: ['Honda Fit'] },
        { make: 'Mazda', slug: 'mazda', supplier: 'Mazda Genuine Parts', initials: 'MG', color: '#9f1239', models: ['Mazda Mazda3'] },
        { make: 'Subaru', slug: 'subaru', supplier: 'Subaru Genuine Parts', initials: 'SG', color: '#1d4ed8', models: ['Subaru Forester'] },
        { make: 'Lexus', slug: 'lexus', supplier: 'Lexus Genuine Parts', initials: 'LG', color: '#6d28d9', models: ['Lexus RX 350'] },
        { make: 'Mercedes-Benz', slug: 'mercedes', supplier: 'Mercedes-Benz Genuine Parts', initials: 'MB', color: '#334155', models: ['Mercedes-Benz C 200', 'Mercedes-Benz GLC'] },
        { make: 'Audi', slug: 'audi', supplier: 'Audi Genuine Parts', initials: 'AU', color: '#111827', models: ['Audi Q5'] },
        { make: 'BMW', slug: 'bmw', supplier: 'BMW Genuine Parts', initials: 'BW', color: '#2563eb', models: ['BMW 330i', 'BMW X3'] },
        { make: 'Land Rover', slug: 'land-rover', supplier: 'Land Rover Genuine Parts', initials: 'LR', color: '#166534', models: ['Land Rover Range Rover'] },
        { make: 'Volkswagen', slug: 'volkswagen', supplier: 'Volkswagen Genuine Parts', initials: 'VW', color: '#1d4ed8', models: ['Volkswagen Tiguan'] }
    ];

    const parts = oemMakes.flatMap((brand) => [
        {
            id: `OEM-${brand.slug}-filter`,
            oem: 'Confirm by VIN',
            name: `${brand.make} Genuine Engine Oil Filter`,
            category: 'Service Kits',
            condition: 'New',
            oemType: 'OEM',
            quoteOnly: true,
            inStock: false,
            warranty: false,
            stockCount: 0,
            price: 0,
            highValue: false,
            make: brand.make,
            fits: brand.models,
            schema: 'filter',
            suppliers: [{ name: brand.supplier, role: 'Genuine OEM · supply on request', initials: brand.initials, bg: `linear-gradient(135deg,${brand.color},#64748b)` }],
            warrantyTerms: 'Warranty is confirmed with the VIN-matched genuine part quotation.',
            delivery: 'Nairobi and nationwide delivery options are confirmed with local availability.',
            featured: true,
            description: `Genuine ${brand.make} engine oil filter request. Exact OEM reference, engine fitment, price, and local availability are verified against the customer VIN before an order is accepted.`
        },
        {
            id: `OEM-${brand.slug}-brakes`,
            oem: 'Confirm by VIN',
            name: `${brand.make} Genuine Front Brake Pad Set`,
            category: 'Parts',
            condition: 'New',
            oemType: 'OEM',
            quoteOnly: true,
            inStock: false,
            warranty: false,
            stockCount: 0,
            price: 0,
            highValue: false,
            make: brand.make,
            fits: brand.models,
            schema: 'brake',
            suppliers: [{ name: brand.supplier, role: 'Genuine OEM · supply on request', initials: brand.initials, bg: `linear-gradient(135deg,${brand.color},#64748b)` }],
            warrantyTerms: 'Warranty is confirmed with the VIN-matched genuine part quotation.',
            delivery: 'Nairobi and nationwide delivery options are confirmed with local availability.',
            featured: true,
            description: `Genuine ${brand.make} front brake pad request. Exact axle, brake package, OEM reference, price, and local availability are confirmed against the customer VIN before an order is accepted.`
        }
    ]);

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
        cars,
        parts,
        initialBuildList,
        initialPickQueue,
        initialPriorityJobs,
        initialOrders,
        initialQuoteRequests,
        initialArchivedInquiries
    };
})(window);
