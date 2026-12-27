/* Project Car Yard — catalogue data.
 * Defines window.NyumbaData: the spare-parts catalogue (49 core items),
 * make/model additionals generated per vehicle, demo inventory derived from
 * the 343-vehicle fleet, and the initial yard-desk state. This file is also
 * loaded by server.js inside a VM, so it must not touch the DOM.
 */
(function () {
    'use strict';

    function slugify(str) {
        return String(str)
            .replace(/½/g, '-1-2')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/&/g, 'and')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .replace(/-{2,}/g, '-');
    }

    function hashCode(str) {
        var h = 0;
        for (var i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
        return Math.abs(h);
    }

    /* ------------------------------------------------------------------ */
    /* Spare parts catalogue (OEM + aftermarket, ICE / EV / heavy / vintage) */
    /* ------------------------------------------------------------------ */
    var PARTS = [
        { id: 'PCY-ENG-001', name: 'Oil Filter (Spin-On)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'OF-2041', price: 850, stock: 120, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['filters', 'engine'], desc: 'Spin-on oil filter for 1.6–3.0L petrol engines.' },
        { id: 'PCY-ENG-002', name: 'Air Filter (Panel)', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '17801-0M020', price: 2400, stock: 85, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['filters', 'engine'], desc: 'Genuine panel air filter for Toyota 1.8–2.5L engines.' },
        { id: 'PCY-ENG-003', name: 'Fuel Filter', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '23300-21010', price: 3100, stock: 64, warranty: true, make: 'Nissan', powertrain: 'ICE', fitmentTags: ['filters', 'engine'], desc: 'In-line fuel filter for Nissan petrol engines.' },
        { id: 'PCY-ENG-004', name: 'Cabin Pollen Filter', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'CF-118', price: 1600, stock: 140, warranty: true, make: 'Honda', powertrain: 'ICE', fitmentTags: ['filters', 'interior'], desc: 'Activated-carbon cabin filter for Honda Civic and Fit.' },
        { id: 'PCY-BRK-001', name: 'Front Brake Pads (Ceramic)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'BP-5521', price: 6800, stock: 48, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['brakes'], desc: 'Ceramic front pads for Toyota sedans and SUVs.' },
        { id: 'PCY-BRK-002', name: 'Slotted Front Rotors (Pair)', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '43512-0K010', price: 14500, stock: 22, warranty: true, make: 'Mercedes-Benz', powertrain: 'ICE', fitmentTags: ['brakes', 'performance'], desc: 'Genuine slotted rotors for Mercedes-Benz C/E-Class.' },
        { id: 'PCY-SUS-001', name: 'Front Shock Absorber', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '48510-60B20', price: 9800, stock: 31, warranty: true, make: 'Mazda', powertrain: 'ICE', fitmentTags: ['suspension'], desc: 'Genuine front strut for Mazda CX-5 and 3.' },
        { id: 'PCY-SUS-002', name: 'Coilover Kit (Set of 4)', category: 'Accessories', condition: 'New', oem: 'Aftermarket', oemCode: 'CO-4X4-SET', price: 68500, stock: 6, warranty: true, make: 'Land Rover', powertrain: 'ICE', fitmentTags: ['suspension', 'offroad', 'performance'], desc: 'Height-adjustable coilovers for 4x4 and performance builds.' },
        { id: 'PCY-SUS-003', name: 'Suspension Bushing Kit', category: 'Service Kits', condition: 'New', oem: 'Aftermarket', oemCode: 'BK-2210', price: 5400, stock: 40, warranty: true, make: 'Subaru', powertrain: 'ICE', fitmentTags: ['suspension'], desc: 'Polyurethane control-arm bushing kit for Subaru Impreza/Forester.' },
        { id: 'PCY-ENG-005', name: 'Iridium Spark Plugs (Set of 4)', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '90919-01235', price: 4600, stock: 96, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['ignition', 'engine'], desc: 'Genuine iridium plugs for Toyota 1.8–2.5L engines.' },
        { id: 'PCY-ENG-006', name: 'Ignition Coil Pack', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '19500-0H020', price: 7200, stock: 28, warranty: true, make: 'Volkswagen', powertrain: 'ICE', fitmentTags: ['ignition', 'engine'], desc: 'Genuine coil pack for VW Golf/Polo 1.4–2.0 TSI.' },
        { id: 'PCY-ENG-007', name: 'Radiator Assembly', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '16410-0H010', price: 18500, stock: 14, warranty: true, make: 'Honda', powertrain: 'ICE', fitmentTags: ['cooling', 'engine'], desc: 'Genuine radiator for Honda Civic 2016–2021.' },
        { id: 'PCY-ENG-008', name: 'Water Pump', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'WP-330', price: 3900, stock: 52, warranty: true, make: 'Nissan', powertrain: 'ICE', fitmentTags: ['cooling', 'engine'], desc: 'Water pump for Nissan 1.6–2.5L engines.' },
        { id: 'PCY-ENG-009', name: 'Timing Chain Kit', category: 'Service Kits', condition: 'New', oem: 'OEM', oemCode: 'TK-1ZZ-SET', price: 12800, stock: 18, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['engine', 'timing'], desc: 'Chain, guides and tensioner kit for Toyota 1ZZ/2ZZ.' },
        { id: 'PCY-ENG-010', name: 'Alternator 150A', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: '27060-0H010', price: 11500, stock: 9, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['electrical', 'engine'], desc: 'Remanufactured 150A alternator for Toyota 2.0–2.5L.' },
        { id: 'PCY-ENG-011', name: 'Starter Motor', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: '28100-0H010', price: 8900, stock: 12, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['electrical', 'engine'], desc: 'Remanufactured starter for Toyota 1.8–2.5L.' },
        { id: 'PCY-ELC-001', name: 'LED Headlight Assembly', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'HL-LED-221', price: 16400, stock: 20, warranty: true, make: 'BMW', powertrain: 'ICE', fitmentTags: ['lighting', 'electrical'], desc: 'LED headlight unit for BMW 3/5-Series F30/F10.' },
        { id: 'PCY-BDY-001', name: 'Front Fender Panel', category: 'Parts', condition: 'Used', oem: 'OEM', oemCode: '53802-0K010', price: 9800, stock: 7, warranty: false, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['body'], desc: 'Yard-tested genuine fender for Toyota Hilux.' },
        { id: 'PCY-ELC-002', name: 'AGM Battery 70Ah', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: '28800-0H010', price: 13500, stock: 26, warranty: true, make: 'Mercedes-Benz', powertrain: 'ICE', fitmentTags: ['electrical'], desc: 'Genuine AGM battery for Mercedes-Benz C/E-Class.' },
        { id: 'PCY-TRN-001', name: 'Clutch Kit (3-Pc)', category: 'Service Kits', condition: 'New', oem: 'OEM', oemCode: '31250-0K010', price: 16800, stock: 11, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['transmission', 'engine'], desc: 'Clutch disc, pressure plate and release bearing for Toyota 2.0–2.5L.' },
        { id: 'PCY-TRN-002', name: 'CV Axle (Front)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'CV-2210', price: 7400, stock: 24, warranty: true, make: 'Honda', powertrain: 'ICE', fitmentTags: ['transmission', 'suspension'], desc: 'Front CV axle for Honda Civic 2016–2021.' },
        { id: 'PCY-ENG-012', name: 'Turbocharger', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: '17201-0L010', price: 42000, stock: 5, warranty: true, make: 'Volkswagen', powertrain: 'ICE', fitmentTags: ['engine', 'performance'], desc: 'Remanufactured turbo for VW 1.4/2.0 TSI.' },
        { id: 'PCY-ENG-013', name: 'AC Compressor', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: '88310-0K010', price: 15800, stock: 8, warranty: true, make: 'Toyota', powertrain: 'ICE', fitmentTags: ['cooling', 'electrical'], desc: 'Remanufactured AC compressor for Toyota 2.0–2.5L.' },
        { id: 'PCY-ENG-014', name: 'Power Steering Pump', category: 'Parts', condition: 'Used', oem: 'OEM', oemCode: '44320-0K010', price: 6900, stock: 6, warranty: false, make: 'Nissan', powertrain: 'ICE', fitmentTags: ['suspension', 'engine'], desc: 'Yard-tested steering pump for Nissan X-Trail.' },
        { id: 'PCY-EV-001', name: 'Regen Brake Pads (EV Compound)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'EVBP-001', price: 9200, stock: 34, warranty: true, make: 'Tesla', powertrain: 'EV', fitmentTags: ['ev-brakes', 'brakes'], desc: 'Low-dust regen-optimised pads for Tesla Model 3/Y.' },
        { id: 'PCY-EV-002', name: 'HEPA Cabin Filter', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'HEPA-001', price: 5800, stock: 44, warranty: true, make: 'Tesla', powertrain: 'EV', fitmentTags: ['filters', 'ev-thermal'], desc: 'HEPA filter with Bioweapon Defense Mode for Tesla.' },
        { id: 'PCY-EV-003', name: 'HV Coolant Control Valve', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'HVCV-220', price: 11800, stock: 16, warranty: true, make: 'Hyundai', powertrain: 'EV', fitmentTags: ['ev-thermal', 'cooling'], desc: 'High-voltage coolant valve for Hyundai Ioniq 5/6.' },
        { id: 'PCY-EV-004', name: '12V Auxiliary Battery', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'AUX12-70', price: 9800, stock: 30, warranty: true, make: 'Kia', powertrain: 'EV', fitmentTags: ['electrical', 'ev-thermal'], desc: 'AGM 12V auxiliary battery for Kia EV6/EV9.' },
        { id: 'PCY-EV-005', name: 'Inverter Relay Module', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'INV-R-110', price: 21400, stock: 7, warranty: true, make: 'BYD', powertrain: 'EV', fitmentTags: ['ev-thermal', 'electrical'], desc: 'Inverter relay module for BYD Seal/Han.' },
        { id: 'PCY-EV-006', name: 'Charge-Port Actuator', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'CPA-88', price: 7600, stock: 19, warranty: true, make: 'Hyundai', powertrain: 'EV', fitmentTags: ['ev-charging', 'electrical'], desc: 'Charge-port door actuator for Hyundai/Kia EVs.' },
        { id: 'PCY-EV-007', name: 'Air Suspension Strut', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'ASS-220', price: 26500, stock: 9, warranty: true, make: 'Tesla', powertrain: 'EV', fitmentTags: ['suspension', 'ev-thermal'], desc: 'Air strut for Tesla Model X/S adaptive suspension.' },
        { id: 'PCY-EV-008', name: 'Aero Undertray', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'AUT-001', price: 8400, stock: 21, warranty: true, make: 'Kia', powertrain: 'EV', fitmentTags: ['aero', 'body'], desc: 'Flat aero undertray for Kia EV6 GT.' },
        { id: 'PCY-HVY-001', name: 'Air-Brake Chamber (Type 30)', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'ABC-30', price: 6200, stock: 38, warranty: true, make: 'Isuzu', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-brakes', 'commercial'], desc: 'Type 30 spring brake chamber for Isuzu N/F-Series.' },
        { id: 'PCY-HVY-002', name: 'Brake Relay Valve', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'RV-4', price: 4800, stock: 42, warranty: true, make: 'Hino', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-brakes', 'commercial'], desc: 'Relay valve for Hino 300/500 Series air brakes.' },
        { id: 'PCY-HVY-003', name: 'Diesel Injector', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: 'INJ-6H', price: 18500, stock: 13, warranty: true, make: 'Isuzu', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-engine', 'engine'], desc: 'Remanufactured injector for Isuzu 6H diesel.' },
        { id: 'PCY-HVY-004', name: 'Turbocharger (Heavy)', category: 'Parts', condition: 'Refurbished', oem: 'OEM', oemCode: 'HT-9', price: 38000, stock: 4, warranty: true, make: 'Hino', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-engine', 'engine'], desc: 'Remanufactured turbo for Hino 700 Series Profia.' },
        { id: 'PCY-HVY-005', name: 'Leaf Spring + U-Bolt Set', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'LS-SET-9', price: 22400, stock: 10, warranty: true, make: 'Mitsubishi Fuso', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-suspension', 'suspension'], desc: 'Rear leaf spring set with U-bolts for Fuso Fighter.' },
        { id: 'PCY-HVY-006', name: 'Kingpin Rebuild Kit', category: 'Service Kits', condition: 'New', oem: 'OEM', oemCode: 'KP-220', price: 9600, stock: 15, warranty: true, make: 'UD Trucks', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-suspension', 'commercial'], desc: 'Kingpin, bush and thrust bearing kit for UD Quon.' },
        { id: 'PCY-HVY-007', name: 'PTO Seal Kit', category: 'Service Kits', condition: 'New', oem: 'OEM', oemCode: 'PTO-SK-1', price: 3400, stock: 28, warranty: true, make: 'Isuzu', powertrain: 'Diesel Heavy', fitmentTags: ['commercial', 'transmission'], desc: 'PTO shaft seal kit for Isuzu N/F-Series.' },
        { id: 'PCY-HVY-008', name: 'Heavy Clutch (14")', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'HC-14', price: 19800, stock: 8, warranty: true, make: 'Hino', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-engine', 'transmission'], desc: '14-inch heavy clutch for Hino 500/700 Series.' },
        { id: 'PCY-HVY-009', name: 'Fuel-Water Separator', category: 'Parts', condition: 'New', oem: 'OEM', oemCode: 'FWS-10', price: 2600, stock: 60, warranty: true, make: 'Mitsubishi Fuso', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-engine', 'filters'], desc: 'Fuel-water separator for Fuso Canter/Fighter.' },
        { id: 'PCY-HVY-010', name: 'Brake Drum Shoes (Set)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'BDS-330', price: 5400, stock: 36, warranty: true, make: 'Isuzu', powertrain: 'Diesel Heavy', fitmentTags: ['heavy-brakes', 'brakes'], desc: 'Drum shoe set for Isuzu N-Series rear brakes.' },
        { id: 'PCY-VIN-001', name: 'Carburetor Rebuild Kit', category: 'Service Kits', condition: 'New', oem: 'Aftermarket', oemCode: 'CRK-2BBL', price: 4800, stock: 17, warranty: true, make: 'Chevrolet', powertrain: 'ICE', fitmentTags: ['vintage-carb', 'engine'], desc: 'Two-barrel carb rebuild kit for classic Chevrolet V8s.' },
        { id: 'PCY-VIN-002', name: 'Distributor Cap & Points', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'DCP-8', price: 1900, stock: 45, warranty: true, make: 'Ford', powertrain: 'ICE', fitmentTags: ['vintage-ignition', 'ignition'], desc: 'Cap and points set for classic Ford V8 distributors.' },
        { id: 'PCY-VIN-003', name: 'Wheel Cylinder (Pair)', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'WC-221', price: 2800, stock: 33, warranty: true, make: 'Chevrolet', powertrain: 'ICE', fitmentTags: ['vintage-ignition', 'brakes'], desc: 'Drum brake wheel cylinders for classic Chevrolet.' },
        { id: 'PCY-VIN-004', name: 'Chrome Trim Set', category: 'Accessories', condition: 'New', oem: 'Aftermarket', oemCode: 'CTS-55', price: 12600, stock: 6, warranty: true, make: 'Cadillac', powertrain: 'ICE', fitmentTags: ['vintage-trim', 'body', 'period'], desc: 'Period-correct chrome trim for 1950s Cadillac.' },
        { id: 'PCY-VIN-005', name: 'Weatherstripping Kit', category: 'Service Kits', condition: 'New', oem: 'Aftermarket', oemCode: 'WSK-63', price: 7300, stock: 12, warranty: true, make: 'Ford', powertrain: 'ICE', fitmentTags: ['vintage-trim', 'body'], desc: 'Full weatherstripping kit for classic Ford coupe.' },
        { id: 'PCY-VIN-006', name: 'Radiator Core', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'RC-3R', price: 15200, stock: 5, warranty: true, make: 'Chevrolet', powertrain: 'ICE', fitmentTags: ['vintage-carb', 'cooling'], desc: 'Three-row radiator core for classic Chevrolet V8.' },
        { id: 'PCY-VIN-007', name: 'Mechanical Fuel Pump', category: 'Parts', condition: 'New', oem: 'Aftermarket', oemCode: 'MFP-6', price: 3100, stock: 21, warranty: true, make: 'Pontiac', powertrain: 'ICE', fitmentTags: ['vintage-carb', 'engine'], desc: 'Mechanical fuel pump for classic Pontiac V8.' }
    ];

    /* ------------------------------------------------------------------ */
    /* Make/model additionals (generated per vehicle, typed IDs)          */
    /* ------------------------------------------------------------------ */
    var ADDITIONAL_TEMPLATES = {
        suv_offroad: [
            ['Snorkel', 'Raised air intake for water crossings', 18500, ['offroad']],
            ['Bull Bar', 'Steel bull bar with recovery points', 42000, ['offroad', 'recovery']],
            ['Electric Winch 12,000 lb', 'Synthetic-rope winch with wireless remote', 68500, ['recovery', 'offroad']],
            ['Lift Kit 2"', 'Suspension lift kit with geometry correction', 54000, ['offroad']],
            ['Front/Rear Diff Locker', 'Air locker for front and rear axles', 92000, ['offroad', 'recovery']],
            ['Roof Rack + Tent', 'Aluminium roof rack with rooftop tent', 118000, ['cargo', 'offroad']],
            ['Skid Plate Set', 'Underbody skid plates, 6 mm aluminium', 26000, ['offroad']],
            ['LED Light Bar 40"', 'IP68 LED light bar with loom and switch', 14500, ['lighting']],
            ['All-Terrain Tires (Set)', 'A/T tires, 265/65 R17, set of four', 58000, ['offroad']]
        ],
        pickup: [
            ['Snorkel', 'Raised air intake for water crossings', 18500, ['offroad']],
            ['Bull Bar', 'Steel bull bar with recovery points', 42000, ['offroad', 'recovery']],
            ['Electric Winch 12,000 lb', 'Synthetic-rope winch with wireless remote', 68500, ['recovery', 'offroad']],
            ['Lift Kit 2"', 'Suspension lift kit with geometry correction', 54000, ['offroad']],
            ['Roof Rack + Tent', 'Aluminium roof rack with rooftop tent', 118000, ['cargo', 'offroad']],
            ['Skid Plate Set', 'Underbody skid plates, 6 mm aluminium', 26000, ['offroad']],
            ['LED Light Bar 40"', 'IP68 LED light bar with loom and switch', 14500, ['lighting']],
            ['All-Terrain Tires (Set)', 'A/T tires, 265/65 R17, set of four', 58000, ['offroad']],
            ['Tonneau Cover', 'Hard folding tonneau cover', 32000, ['cargo']]
        ],
        muscle: [
            ['Cold-Air Intake', 'High-flow intake with sealed airbox', 9800, ['performance']],
            ['Cat-Back Exhaust', 'Stainless cat-back with active valves', 46000, ['performance']],
            ['Carbon Splitter', 'Carbon-fibre front splitter', 22000, ['aero', 'performance']],
            ['Carbon Diffuser', 'Carbon-fibre rear diffuser', 18000, ['aero']],
            ['Forged Wheels (Set)', 'Forged alloy wheels, set of four', 145000, ['performance']],
            ['Big-Brake Kit', 'Six-piston big-brake kit, front and rear', 98000, ['brakes', 'performance']],
            ['Short Shifter', 'Short-throw shifter with billet knob', 6500, ['performance', 'interior']],
            ['Racing Harness', 'Six-point harness with FIA mounts', 12000, ['interior', 'safety']]
        ],
        supercar: [
            ['Cold-Air Intake', 'High-flow intake with sealed airbox', 9800, ['performance']],
            ['Cat-Back Exhaust', 'Titanium cat-back exhaust', 68000, ['performance']],
            ['Carbon Splitter', 'Carbon-fibre front splitter', 22000, ['aero', 'performance']],
            ['Carbon Diffuser', 'Carbon-fibre rear diffuser', 18000, ['aero']],
            ['Forged Wheels (Set)', 'Forged alloy wheels, set of four', 145000, ['performance']],
            ['Big-Brake Kit', 'Carbon-ceramic big-brake kit', 180000, ['brakes', 'performance']],
            ['Short Shifter', 'Short-throw shifter with billet knob', 6500, ['performance', 'interior']],
            ['Racing Harness', 'Six-point harness with FIA mounts', 12000, ['interior', 'safety']]
        ],
        ev: [
            ['L2 Wallbox 11 kW', 'Smart wallbox with load balancing', 42000, ['charging']],
            ['CCS2 Adapter', 'CCS2 to Type-2 charging adapter', 3800, ['charging']],
            ['Type-2 Adapter', 'Type-2 to Type-1 adapter cable', 2900, ['charging']],
            ['NACS Adapter', 'NACS to CCS1 adapter', 4500, ['charging']],
            ['V2L Cable', 'Vehicle-to-load discharge cable', 6800, ['charging', 'storage']],
            ['Frunk Organizer', 'Modular frunk storage system', 3400, ['storage']],
            ['Thermal Kit', 'Battery thermal management upgrade', 26000, ['thermal']],
            ['Aero Wheel Covers', 'Aero-optimised wheel covers', 5200, ['aero']]
        ],
        lorry_truck: [
            ['Fifth-Wheel Coupling', '50 mm fifth-wheel coupling, 36 t rated', 68000, ['commercial']],
            ['Hydraulic PTO', 'Hydraulic power take-off with controls', 92000, ['commercial']],
            ['Tarp + Tie-Down Set', 'Heavy-duty tarp with ratchet tie-downs', 8500, ['cargo', 'commercial']],
            ['Aux Fuel Tank 400 L', 'Aluminium auxiliary fuel tank', 54000, ['commercial']],
            ['Dashcam + Telematics', '4G dashcam with fleet telematics', 18000, ['safety', 'commercial']],
            ['Rear Camera Kit', 'Reverse camera with night vision', 9500, ['safety']],
            ['Mud Flap Set', 'Heavy-duty mud flap set', 4200, ['safety', 'commercial']]
        ],
        bus_coach: [
            ['Dashcam + Telematics', '4G dashcam with fleet telematics', 18000, ['safety', 'commercial']],
            ['Rear Camera Kit', 'Reverse camera with night vision', 9500, ['safety']],
            ['Mud Flap Set', 'Heavy-duty mud flap set', 4200, ['safety', 'commercial']],
            ['Aux Fuel Tank 400 L', 'Aluminium auxiliary fuel tank', 54000, ['commercial']],
            ['Passenger Wi-Fi Router', 'Dual-band 4G passenger Wi-Fi', 12000, ['comfort']]
        ],
        sedan: [
            ['Laser Floor Mats', 'Laser-cut all-weather floor mats', 4500, ['comfort', 'interior']],
            ['Ceramic Window Tint', 'Ceramic tint, 85% heat rejection', 16000, ['comfort']],
            ['Roof Box 450 L', 'Aerodynamic roof box, 450 litres', 38000, ['cargo']],
            ['Wireless CarPlay/AA', 'Wireless CarPlay and Android Auto module', 9800, ['interior']],
            ['Tow Bar', 'Detachable tow bar, 1,800 kg rated', 24000, ['cargo']],
            ['Car Cover', 'Tailored indoor/outdoor car cover', 6800, ['comfort']]
        ],
        hatch: [
            ['Laser Floor Mats', 'Laser-cut all-weather floor mats', 4500, ['comfort', 'interior']],
            ['Ceramic Window Tint', 'Ceramic tint, 85% heat rejection', 16000, ['comfort']],
            ['Roof Box 450 L', 'Aerodynamic roof box, 450 litres', 38000, ['cargo']],
            ['Wireless CarPlay/AA', 'Wireless CarPlay and Android Auto module', 9800, ['interior']],
            ['Tow Bar', 'Detachable tow bar, 1,500 kg rated', 22000, ['cargo']],
            ['Car Cover', 'Tailored indoor/outdoor car cover', 6800, ['comfort']]
        ],
        luxury: [
            ['Laser Floor Mats', 'Laser-cut all-weather floor mats', 4500, ['comfort', 'interior']],
            ['Ceramic Window Tint', 'Ceramic tint, 85% heat rejection', 16000, ['comfort']],
            ['Roof Box 450 L', 'Aerodynamic roof box, 450 litres', 38000, ['cargo']],
            ['Wireless CarPlay/AA', 'Wireless CarPlay and Android Auto module', 9800, ['interior']],
            ['Tow Bar', 'Detachable tow bar, 1,800 kg rated', 24000, ['cargo']],
            ['Car Cover', 'Tailored indoor/outdoor car cover', 6800, ['comfort']]
        ],
        vintage: [
            ['Period Steering Wheel', 'Period-correct wood-rim steering wheel', 18500, ['period', 'interior']],
            ['Bluetooth Classic Radio', 'Period-look radio with Bluetooth', 14500, ['period', 'electrical']],
            ['Electronic Ignition', 'Points-to-electronic ignition conversion', 9800, ['period', 'electrical']],
            ['Stainless Bolt Kit', 'Stainless fastener kit, 120 pieces', 4200, ['period']],
            ['Satin Car Cover', 'Satin-finish tailored car cover', 6800, ['period', 'comfort']]
        ]
    };

    var ADDITIONAL_CODES = {
        'Snorkel': 'SNK', 'Bull Bar': 'BLB', 'Electric Winch 12,000 lb': 'WNCH', 'Lift Kit 2"': 'LFTK',
        'Front/Rear Diff Locker': 'DIFL', 'Roof Rack + Tent': 'RRTT', 'Skid Plate Set': 'SKDP',
        'LED Light Bar 40"': 'LEDB', 'All-Terrain Tires (Set)': 'ATIR', 'Tonneau Cover': 'TONN',
        'Cold-Air Intake': 'CAI', 'Cat-Back Exhaust': 'CBE', 'Carbon Splitter': 'CSPL',
        'Carbon Diffuser': 'CDIF', 'Forged Wheels (Set)': 'FRGW', 'Big-Brake Kit': 'BBK',
        'Short Shifter': 'SHSH', 'Racing Harness': 'HRNS', 'L2 Wallbox 11 kW': 'WLBX',
        'CCS2 Adapter': 'CCS2', 'Type-2 Adapter': 'T2AD', 'NACS Adapter': 'NACS',
        'V2L Cable': 'V2LC', 'Frunk Organizer': 'FRNK', 'Thermal Kit': 'THRM',
        'Aero Wheel Covers': 'AERO', 'Fifth-Wheel Coupling': 'FTHW', 'Hydraulic PTO': 'HPTO',
        'Tarp + Tie-Down Set': 'TRP', 'Aux Fuel Tank 400 L': 'AXTK', 'Dashcam + Telematics': 'DASH',
        'Rear Camera Kit': 'RCAM', 'Mud Flap Set': 'MDFL', 'Passenger Wi-Fi Router': 'WIFI',
        'Laser Floor Mats': 'MATS', 'Ceramic Window Tint': 'TINT', 'Roof Box 450 L': 'RBX',
        'Wireless CarPlay/AA': 'WCAR', 'Tow Bar': 'TOWB', 'Car Cover': 'COVR',
        'Period Steering Wheel': 'PSW', 'Bluetooth Classic Radio': 'BCRD',
        'Electronic Ignition': 'EIGN', 'Stainless Bolt Kit': 'SBK', 'Satin Car Cover': 'SCOV'
    };

    function buildAdditionals(vehicles) {
        var out = [];
        (vehicles || []).forEach(function (vehicle) {
            var templates = ADDITIONAL_TEMPLATES[vehicle.vehicleClass] || ADDITIONAL_TEMPLATES.sedan;
            var seed = hashCode(vehicle.slug);
            var count = 3 + (seed % 2);
            var usedIdx = {};
            var pickedIdx = [];
            for (var step = 0; pickedIdx.length < count && step < templates.length * 3; step++) {
                var ti = (seed + step * 5) % templates.length;
                if (usedIdx[ti]) continue;
                usedIdx[ti] = true;
                pickedIdx.push(ti);
            }
            for (var i = 0; i < pickedIdx.length; i++) {
                var tpl = templates[pickedIdx[i]];
                var code = ADDITIONAL_CODES[tpl[0]] || 'GEN';
                var id = slugify(vehicle.make) + '-' + slugify(vehicle.model) + '-' + code.toLowerCase();
                out.push({
                    id: id,
                    name: tpl[0],
                    category: 'Accessories',
                    condition: 'New',
                    oem: 'Aftermarket',
                    oemCode: code + '-' + vehicle.id,
                    price: tpl[2],
                    stock: 2 + ((seed + i * 7) % 14),
                    warranty: true,
                    make: vehicle.make,
                    powertrain: vehicle.powertrain,
                    vehicleSlug: vehicle.slug,
                    vehicleName: vehicle.make + ' ' + vehicle.model,
                    fitmentTags: tpl[3].slice(),
                    desc: tpl[1] + ' — model-matched for ' + vehicle.make + ' ' + vehicle.model + ' (' + vehicle.yearLabel + ').'
                });
            }
        });
        return out;
    }

    /* ------------------------------------------------------------------ */
    /* Demo inventory derived from the fleet (home page showcase)         */
    /* ------------------------------------------------------------------ */
    var HOME_MAKES = ['Toyota', 'Nissan', 'Honda', 'Mazda', 'Subaru', 'Mercedes-Benz', 'Audi', 'BMW', 'Land Rover', 'Volkswagen'];

    var KENYA_TOWNS = ['Nairobi', 'Mombasa', 'Nakuru', 'Kisumu', 'Eldoret', 'Thika', 'Nyeri', 'Naivasha', 'Meru', 'Kitale'];

    var BODY_TYPES = {
        suv_offroad: 'SUV',
        pickup: 'Pickup/Truck',
        lorry_truck: 'Van/Bus',
        bus_coach: 'Van/Bus',
        supercar: 'Sports Car',
        muscle: 'Sports Car',
        ev: 'SUV',
        sedan: 'Saloon',
        hatch: 'Hatchback (Dudu)',
        luxury: 'Saloon',
        vintage: 'Saloon'
    };

    function fuelFromPowertrain(powertrain) {
        if (powertrain === 'EV') return 'Electric';
        if (powertrain === 'Diesel Heavy' || powertrain === 'Diesel') return 'Diesel';
        return 'Petrol';
    }

    function ccFromEngine(engine) {
        var m = String(engine || '').match(/(\d+(?:[.,]\d+)?)\s*L/i);
        if (!m) return null;
        var v = parseFloat(m[1].replace(',', '.'));
        return Math.round(v * 1000);
    }

    function buildDemoInventory(vehicles) {
        var pool = (vehicles || []).filter(function (v) {
            return HOME_MAKES.indexOf(v.make) !== -1 && v.vehicleClass !== 'lorry_truck' && v.vehicleClass !== 'bus_coach';
        });
        var picked = [];
        var seen = {};
        pool.forEach(function (v) {
            if (picked.length >= 18) return;
            if (seen[v.make]) return;
            seen[v.make] = true;
            picked.push(v);
        });
        pool.forEach(function (v) {
            if (picked.length >= 18) return;
            if (picked.indexOf(v) === -1) picked.push(v);
        });
        return picked.map(function (v) {
            var h = hashCode(v.slug);
            var price = 450000 + (h % 40) * 50000;
            var mileage = 18000 + (h % 17) * 5000;
            var conditions = ['New', 'Used', 'Refurbished'];
            var originRoll = h % 100;
            var origin = originRoll < 40 ? 'Kenyan Used' : originRoll < 75 ? 'Foreign Used Import' : 'Brand New';
            var sellerRoll = h % 7;
            var isPrivate = sellerRoll === 0;
            var pro = sellerRoll === 1;
            return {
                id: 'INV-' + v.id,
                vehicleSlug: v.slug,
                make: v.make,
                model: v.model,
                year: v.year,
                yearLabel: v.yearLabel,
                price: price,
                mileage: mileage,
                inStock: (h % 5) !== 0,
                warranty: (h % 3) !== 0,
                condition: conditions[h % 3],
                region: v.region,
                vehicleClass: v.vehicleClass,
                silhouette: v.silhouette,
                factoryColorHex: v.factoryColorHex,
                summary: v.summary,
                bodyType: BODY_TYPES[v.vehicleClass] || 'Saloon',
                fuel: fuelFromPowertrain(v.powertrain),
                transmission: (v.specs && v.specs.transmission) || '—',
                cc: ccFromEngine(v.specs && v.specs.engine),
                origin: origin,
                location: KENYA_TOWNS[h % KENYA_TOWNS.length],
                seller: isPrivate ? 'Private seller' : 'Nyumba Motors',
                sellerType: isPrivate ? 'Private seller' : 'Dealer',
                proSeller: pro
            };
        });
    }

    /* ------------------------------------------------------------------ */
    /* Initial yard-desk state                                            */
    /* ------------------------------------------------------------------ */
    var initialBuildList = [
        { id: 'BLD-001', name: 'Slotted Front Rotors (Pair)', ref: 'PCY-BRK-002', price: 14500, qty: 1, note: 'Mercedes-Benz C-Class' },
        { id: 'BLD-002', name: 'Coilover Kit (Set of 4)', ref: 'PCY-SUS-002', price: 68500, qty: 1, note: 'Land Rover build' },
        { id: 'BLD-003', name: 'LED Light Bar 40"', ref: 'toyota-hilux-gr-sport-ledb', price: 14500, qty: 1, note: 'Hilux GR Sport' }
    ];
    var initialPickQueue = [
        { id: 'PCK-001', name: 'Oil Filter (Spin-On) ×12', ref: 'PCY-ENG-001', bay: 'Bay 03', price: 10200, qty: 12 },
        { id: 'PCK-002', name: 'Front Brake Pads (Ceramic) ×4', ref: 'PCY-BRK-001', bay: 'Bay 01', price: 27200, qty: 4 },
        { id: 'PCK-003', name: 'Air-Brake Chamber (Type 30) ×6', ref: 'PCY-HVY-001', bay: 'Bay 07', price: 37200, qty: 6 }
    ];
    var initialPriorityJobs = [
        { id: 'JOB-001', name: 'Hilux GR Sport — pre-delivery inspection', ref: 'toyota-hilux-gr-sport', bay: 'Workshop 2', price: 0, qty: 1 },
        { id: 'JOB-002', name: 'Land Cruiser 79 — snorkel fitment', ref: 'toyota-land-cruiser-79-series-double-cab-snk', bay: 'Workshop 1', price: 18500, qty: 1 }
    ];
    var initialArchivedInquiries = [
        { id: 'ARC-001', name: 'Worn brake disc photo set', ref: 'PCY-BRK-002', price: 0, qty: 1, note: 'Archived 2026-11-02' }
    ];

    var fleetVehicles = (typeof window !== 'undefined' && window.NyumbaFleet && Array.isArray(window.NyumbaFleet.vehicles))
        ? window.NyumbaFleet.vehicles : [];

    window.NyumbaData = {
        parts: PARTS,
        additionals: buildAdditionals(fleetVehicles),
        inventory: buildDemoInventory(fleetVehicles),
        vehicles: fleetVehicles,
        initialBuildList: initialBuildList,
        initialPickQueue: initialPickQueue,
        initialPriorityJobs: initialPriorityJobs,
        initialArchivedInquiries: initialArchivedInquiries
    };
})();
