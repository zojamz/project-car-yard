/* Project Car Yard — China roster (26 vehicles). */
(function () {
    'use strict';
    var SU = 'suv_offroad', EV = 'ev', SE = 'sedan', PU = 'pickup', LU = 'luxury', HA = 'hatch';
    var sS = 'sedan', sSU = 'suv_offroad', sP = 'pickup', sV = 'van';
    var ICE = 'ICE', EVp = 'EV', HYB = 'Hybrid';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData.china = [
        ["BYD", "Seal", "2024", 2024, EV, sS, EVp, "AWD", "#00C8F0", "China", "The Seal brings BYD's e-Platform 3.0 to the world: cell-to-body structure and 520 km of range.", "Dual-motor electric", "523 hp", "Single-speed", 5],
        ["BYD", "Atto 3 (Yuan Plus)", "2024", 2024, EV, sSU, EVp, "FWD", "#F4F7FA", "China", "The Atto 3 is BYD's global crossover: Blade Battery, 420 km range and dragon-face styling.", "Single-motor electric", "201 hp", "Single-speed", 5],
        ["BYD", "Han EV", "2024", 2024, EV, sS, EVp, "AWD", "#1E232A", "China", "The Han EV is BYD's flagship sedan: 517 hp, DiPilot cockpit and a 700 km CLTC range claim.", "Dual-motor electric", "517 hp", "Single-speed", 5],
        ["BYD", "Tang EV", "2024", 2024, EV, sSU, EVp, "AWD", "#C8102E", "China", "The Tang EV: seven seats, 517 hp and Blade Battery safety in a family SUV.", "Dual-motor electric", "517 hp", "Single-speed", 7],
        ["BYD", "Dolphin", "2024", 2024, EV, sS, EVp, "FWD", "#00C8F0", "China", "The Dolphin is BYD's compact EV hatch: Ocean-series styling and 427 km of range.", "Single-motor electric", "201 hp", "Single-speed", 5],
        ["BYD", "Yangwang U8", "2024", 2024, EV, sSU, EVp, "AWD", "#1F8A5B", "China", "Four motors, 1,180 hp and tank turns. The Yangwang U8 is a luxury off-road EV flagship.", "Quad-motor electric", "1,180 hp", "Single-speed", 5],
        ["BYD", "Shark PHEV Pickup", "2024", 2024, PU, sP, HYB, "AWD", "#525C68", "China", "The Shark is BYD's first pickup: a 1.5-litre PHEV system, 430 hp and a double-cab bed.", "1.5L PHEV system", "430 hp", "E-CVT", 5],
        ["NIO", "ET7", "2024", 2024, EV, sS, EVp, "AWD", "#1E232A", "China", "The ET7: battery-swap capability, NOP autonomous driving and a cabin that rivals German flagships.", "Dual-motor electric", "644 hp", "Single-speed", 5],
        ["NIO", "ES8/EL8", "2024", 2024, EV, sSU, EVp, "AWD", "#F4F7FA", "China", "The ES8/EL8 is NIO's six-seat flagship SUV with battery swap and 900V architecture.", "Dual-motor electric", "644 hp", "Single-speed", 6],
        ["XPeng", "P7", "2024", 2024, EV, sS, EVp, "AWD", "#525C68", "China", "The P7: XNGP autonomous driving, 706 km range and a fastback silhouette.", "Dual-motor electric", "430 hp", "Single-speed", 5],
        ["XPeng", "G9", "2024", 2024, EV, sSU, EVp, "AWD", "#00C8F0", "China", "The G9 is XPeng's flagship SUV: 800V charging, XNGP and a 570 km range.", "Dual-motor electric", "523 hp", "Single-speed", 5],
        ["Li Auto", "L9", "2024", 2024, EV, sSU, EVp, "AWD", "#1E232A", "China", "The L9: a range-extender SUV with a 44.5 kWh battery, 215 km electric range and six seats.", "1.5L range-extender + electric", "449 hp", "Single-speed", 6],
        ["Li Auto", "Mega", "2024", 2024, EV, sV, EVp, "AWD", "#F4F7FA", "China", "The Mega is a 7-seat electric MPV with a 0.215 Cd drag coefficient and 800V charging.", "Dual-motor electric", "544 hp", "Single-speed", 7],
        ["Zeekr", "001", "2024", 2024, EV, sS, EVp, "AWD", "#C8102E", "China", "The 001: a shooting-brake EV with 544 hp, 741 km range and Geely's SEA architecture.", "Dual-motor electric", "544 hp", "Single-speed", 5],
        ["Zeekr", "009", "2024", 2024, EV, sV, EVp, "AWD", "#1E232A", "China", "The 009 is a luxury electric MPV: 544 hp, six seats and a 822 km CLTC range.", "Dual-motor electric", "544 hp", "Single-speed", 6],
        ["Geely", "Coolray", "2024", 2024, SU, sSU, ICE, "FWD", "#F4F7FA", "China", "The Coolray is Geely's compact SUV: a 1.5-litre turbo, DCT and sharp B-segment styling.", "1.5L turbocharged I3", "177 hp", "7-speed dual-clutch", 5],
        ["Geely", "Monjaro", "2024", 2024, SU, sSU, ICE, "AWD", "#525C68", "China", "The Monjaro: a 2.0-litre turbo, eight-speed automatic and a cabin trimmed like a luxury car.", "2.0L turbocharged I4", "238 hp", "8-speed automatic", 5],
        ["Lynk & Co", "03+", "2024", 2024, SE, sS, ICE, "FWD", "#00C8F0", "China", "The 03+ is a 265 hp hot sedan with a 0-100 time under six seconds. Lynk & Co's performance flagship.", "2.0L turbocharged I4", "265 hp", "8-speed automatic", 5],
        ["Chery", "Tiggo 8 Pro", "2024", 2024, SU, sSU, ICE, "FWD", "#C97A10", "China", "The Tiggo 8 Pro: seven seats, a 2.0-litre turbo and a price that undercuts rivals by a wide margin.", "2.0L turbocharged I4", "254 hp", "7-speed dual-clutch", 7],
        ["Haval", "H6", "2024", 2024, SU, sSU, ICE, "FWD", "#C8102E", "China", "The H6 is China's best-selling SUV for years: a 1.5-litre turbo and a cabin packed with tech.", "1.5L turbocharged I4", "150 hp", "7-speed dual-clutch", 5],
        ["GWM", "Tank 300", "2024", 2024, SU, sSU, ICE, "4WD", "#1F8A5B", "China", "The Tank 300: a 2.0-litre turbo, low-range transfer case and a boxy off-road silhouette.", "2.0L turbocharged I4", "227 hp", "8-speed automatic", 5],
        ["GWM", "Tank 500", "2024", 2024, SU, sSU, ICE, "4WD", "#1E232A", "China", "The Tank 500: a 3.0-litre V6, seven seats and a luxury off-road SUV flagship.", "3.0L turbocharged V6", "354 hp", "9-speed automatic", 7],
        ["Hongqi", "H9", "2024", 2024, LU, sS, ICE, "RWD", "#1E232A", "China", "The H9 is Hongqi's flagship sedan: a 3.0-litre V6, air suspension and state-limousine presence.", "3.0L turbocharged V6", "283 hp", "7-speed dual-clutch", 5],
        ["GAC Aion", "Y Plus", "2024", 2024, EV, sSU, EVp, "FWD", "#F4F7FA", "China", "The Aion Y Plus: a spacious electric crossover with a 430 km range and a flat floor.", "Single-motor electric", "204 hp", "Single-speed", 5],
        ["Changan", "UNI-K", "2024", 2024, SU, sSU, ICE, "AWD", "#525C68", "China", "The UNI-K: a 2.0-litre turbo, AWD and a futuristic cabin with a 12.3-inch display.", "2.0L turbocharged I4", "233 hp", "8-speed automatic", 5],
        ["Jetour", "T2 (Traveller)", "2024", 2024, SU, sSU, ICE, "4WD", "#C97A10", "China", "The T2 Traveller: a boxy 2.0-litre turbo SUV with a 4WD system built for overlanding.", "2.0L turbocharged I4", "254 hp", "7-speed dual-clutch", 5],
        ["Sinotruk","Howo T7","2026",2026,"lorry_truck","lorry_truck","Diesel Heavy","RWD","#4B5563","China","The 2026 Sinotruk Howo T7: 4.5L turbo diesel (279 hp), 5-speed manual with RWD. Listed in Kenya around KES 7,200,000.","4.5L turbo diesel","279 hp","5-speed manual",3],
        ["Sinotruk","Howo NX","2025",2025,"lorry_truck","lorry_truck","Diesel Heavy","RWD","#4B5563","China","The 2025 Sinotruk Howo NX: 9.7L turbo diesel (601 hp), 5-speed manual with RWD. Listed in Kenya around KES 7,000,000.","9.7L turbo diesel","601 hp","5-speed manual",3]
    ];
})();
