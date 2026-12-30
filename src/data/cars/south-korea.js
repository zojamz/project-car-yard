/* Project Car Yard — South Korea roster (25 vehicles). */
(function () {
    'use strict';
    var SU = 'suv_offroad', EV = 'ev', SE = 'sedan', PU = 'pickup', LU = 'luxury', HA = 'hatch', LT = 'lorry_truck';
    var sS = 'sedan', sSU = 'suv_offroad', sP = 'pickup', sV = 'van';
    var ICE = 'ICE', EVp = 'EV', HYB = 'Hybrid', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData['south-korea'] = [
        ["Hyundai", "Ioniq 5", "2024", 2024, EV, sSU, EVp, "AWD", "#00C8F0", "South Korea", "The Ioniq 5: 800V charging, a flat floor and retro-futuristic styling. The EV benchmark.", "Dual-motor electric", "320 hp", "Single-speed", 5],
        ["Hyundai", "Ioniq 6", "2024", 2024, EV, sS, EVp, "AWD", "#1E232A", "South Korea", "The Ioniq 6: a 0.21 Cd streamliner with 614 km of range. Aerodynamics as design.", "Dual-motor electric", "320 hp", "Single-speed", 5],
        ["Hyundai", "Elantra N", "2024", 2024, SE, sS, ICE, "FWD", "#C8102E", "South Korea", "The Elantra N: a 276 hp 2.0-litre turbo, electronic LSD and a chassis that begs for back roads.", "2.0L turbocharged I4", "276 hp", "8-speed dual-clutch", 5],
        ["Hyundai", "Sonata", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "South Korea", "The Sonata: a 2.5-litre four, SmartSense safety tech and a sedan cabin built for comfort.", "2.5L naturally aspirated I4", "191 hp", "8-speed automatic", 5],
        ["Hyundai", "Tucson", "2024", 2024, SU, sSU, ICE, "FWD", "#525C68", "South Korea", "The Tucson: a 2.5-litre four, HTRAC AWD options and a cabin that rivals luxury brands.", "2.5L naturally aspirated I4", "187 hp", "8-speed automatic", 5],
        ["Hyundai", "Santa Fe (MX5)", "2024", 2024, SU, sSU, ICE, "AWD", "#1F8A5B", "South Korea", "The MX5 Santa Fe: a 2.5-litre turbo, HTRAC AWD and a boxy new silhouette.", "2.5L turbocharged I4", "281 hp", "8-speed dual-clutch", 7],
        ["Hyundai", "Palisade", "2024", 2024, SU, sSU, ICE, "AWD", "#1E232A", "South Korea", "The Palisade: a 3.8-litre V6, three rows and a cabin that punches at luxury prices.", "3.8L naturally aspirated V6", "291 hp", "8-speed automatic", 8],
        ["Hyundai", "Kona Electric", "2024", 2024, EV, sSU, EVp, "FWD", "#00C8F0", "South Korea", "The Kona Electric: 490 km of range in a compact SUV with 800V-capable charging.", "Single-motor electric", "201 hp", "Single-speed", 5],
        ["Hyundai", "Staria", "2024", 2024, LU, sV, DH, "AWD", "#F4F7FA", "South Korea", "The Staria: a spaceship MPV with a 2.2-litre diesel, AWD and a lounge cabin.", "2.2L turbo diesel I4", "177 hp", "8-speed automatic", 9],
        ["Hyundai", "Porter II", "2024", 2024, LT, sP, DH, "RWD", "#F4F7FA", "South Korea", "The Porter II: a 2.5-litre diesel pickup that is the backbone of Korean small business.", "2.5L turbo diesel I4", "130 hp", "6-speed manual", 3],
        ["Kia", "EV6 GT", "2024", 2024, EV, sS, EVp, "AWD", "#C8102E", "South Korea", "The EV6 GT: 577 hp, drift mode and a 0-100 time of 3.5 seconds. The hot EV benchmark.", "Dual-motor electric", "577 hp", "Single-speed", 5],
        ["Kia", "EV9", "2024", 2024, EV, sSU, EVp, "AWD", "#F4F7FA", "South Korea", "The EV9: a three-row electric SUV with 800V charging and 541 km of range.", "Dual-motor electric", "379 hp", "Single-speed", 7],
        ["Kia", "Telluride", "2024", 2024, SU, sSU, ICE, "AWD", "#525C68", "South Korea", "The Telluride: a 3.8-litre V6, three rows and the SUV that reset the segment.", "3.8L naturally aspirated V6", "291 hp", "8-speed automatic", 8],
        ["Kia", "Sorento", "2024", 2024, SU, sSU, ICE, "AWD", "#1F8A5B", "South Korea", "The Sorento: a 2.5-litre turbo, Terrain Mode AWD and a seven-seat cabin.", "2.5L turbocharged I4", "281 hp", "8-speed dual-clutch", 7],
        ["Kia", "Sportage", "2024", 2024, SU, sSU, ICE, "AWD", "#00C8F0", "South Korea", "The Sportage: a 2.5-litre four, X-Line off-road trim and a cabin that feels a class up.", "2.5L naturally aspirated I4", "187 hp", "8-speed automatic", 5],
        ["Kia", "Stinger GT", "2023", 2023, SE, sS, ICE, "RWD", "#1E232A", "South Korea", "The Stinger GT: a 3.3-litre twin-turbo V6, rear-drive balance and a fastback silhouette.", "3.3L twin-turbo V6", "365 hp", "8-speed automatic", 5],
        ["Kia", "Carnival", "2024", 2024, LU, sV, ICE, "FWD", "#F4F7FA", "South Korea", "The Carnival: a 3.5-litre V6, slide-away seats and the MPV that drives like an SUV.", "3.5L naturally aspirated V6", "290 hp", "8-speed automatic", 8],
        ["Kia", "K5 GT", "2024", 2024, SE, sS, ICE, "FWD", "#C8102E", "South Korea", "The K5 GT: a 290 hp 2.5-litre turbo in a fastback sedan with a dual-clutch gearbox.", "2.5L turbocharged I4", "290 hp", "8-speed dual-clutch", 5],
        ["Kia", "Seltos", "2024", 2024, SU, sSU, ICE, "AWD", "#525C68", "South Korea", "The Seltos: a 1.6-litre turbo, AWD and a cabin packed with features for the price.", "1.6L turbocharged I4", "195 hp", "8-speed automatic", 5],
        ["Genesis", "G70", "2024", 2024, LU, sS, ICE, "RWD", "#1E232A", "South Korea", "The G70: a 3.3-litre twin-turbo V6, rear-drive balance and a cabin that rivals the Germans.", "3.3L twin-turbo V6", "365 hp", "8-speed automatic", 5],
        ["Genesis", "G80", "2024", 2024, LU, sS, ICE, "AWD", "#F4F7FA", "South Korea", "The G80: a 3.5-litre twin-turbo V6, air suspension and a cabin of quiet luxury.", "3.5L twin-turbo V6", "375 hp", "8-speed automatic", 5],
        ["Genesis", "G90", "2024", 2024, LU, sS, ICE, "AWD", "#1E232A", "South Korea", "The G90: Genesis's flagship sedan with a 3.5-litre V6, air suspension and first-class rear seats.", "3.5L twin-turbo V6", "375 hp", "8-speed automatic", 5],
        ["Genesis", "GV70", "2024", 2024, LU, sSU, ICE, "AWD", "#525C68", "South Korea", "The GV70: a 3.5-litre twin-turbo V6, air suspension and a cabin that feels bespoke.", "3.5L twin-turbo V6", "375 hp", "8-speed automatic", 5],
        ["Genesis", "GV80", "2024", 2024, LU, sSU, ICE, "AWD", "#1E232A", "South Korea", "The GV80: a 3.5-litre twin-turbo V6, three rows and a flagship luxury SUV cabin.", "3.5L twin-turbo V6", "375 hp", "8-speed automatic", 7],
        ["KG Mobility", "Rexton", "2024", 2024, SU, sSU, DH, "4WD", "#1F8A5B", "South Korea", "The Rexton: a 2.2-litre diesel, body-on-frame 4WD and seven seats for the money.", "2.2L turbo diesel I4", "202 hp", "6-speed automatic", 7],
        ["Hyundai","H-1","2014",2014,"sedan","sedan","ICE","FWD","#4B5563","South Korea","The 2014 Hyundai H-1: 4.0L turbo diesel (248 hp), 5-speed manual with FWD. Listed in Kenya around KES 1,590,000.","4.0L turbo diesel","248 hp","5-speed manual",5],
        ["Hyundai","Accent","2012",2012,"sedan","sedan","ICE","FWD","#4B5563","South Korea","The 2012 Hyundai Accent: 3.5L turbo diesel (217 hp), 5-speed manual with FWD. Listed in Kenya around KES 950,000.","3.5L turbo diesel","217 hp","5-speed manual",5],
        ["Hyundai","ix35","2015",2015,"sedan","sedan","ICE","FWD","#4B5563","South Korea","The 2015 Hyundai ix35: 2.0L petrol (150 hp), automatic with FWD. Listed in Kenya around KES 1,150,000.","2.0L petrol","150 hp","Automatic",5],
        ["Hyundai","HD 72","2014",2014,"sedan","sedan","ICE","FWD","#4B5563","South Korea","The 2014 Hyundai HD 72: 3.9L turbo diesel (242 hp), 5-speed manual with FWD. Listed in Kenya around KES 1,490,000.","3.9L turbo diesel","242 hp","5-speed manual",5]
    ];
})();
