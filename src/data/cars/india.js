/* Project Car Yard — India roster (24 vehicles). */
(function () {
    'use strict';
    var SU = 'suv_offroad', EV = 'ev', SE = 'sedan', HA = 'hatch', VI = 'vintage', LT = 'lorry_truck', MU = 'muscle', LU = 'luxury';
    var sS = 'sedan', sSU = 'suv_offroad', sLH = 'lorry_heavy', sVC = 'vintage_classic', sC = 'coupe', sV = 'van';
    var ICE = 'ICE', EVp = 'EV', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData.india = [
        ["Tata", "Nexon EV", "2024", 2024, EV, sSU, EVp, "FWD", "#00C8F0", "India", "The Nexon EV: India's best-selling electric SUV with 325 km of range and a 5-star safety rating.", "Single-motor electric", "143 hp", "Single-speed", 5],
        ["Tata", "Harrier", "2024", 2024, SU, sSU, DH, "FWD", "#1E232A", "India", "The Harrier: a 2.0-litre diesel, ADAS Level 2 and a cabin that rivals cars twice the price.", "2.0L turbo diesel I4", "170 hp", "6-speed automatic", 5],
        ["Tata", "Safari", "2024", 2024, SU, sSU, DH, "FWD", "#525C68", "India", "The Safari: a seven-seat Harrier sibling with a 2.0-litre diesel and captain seats.", "2.0L turbo diesel I4", "170 hp", "6-speed automatic", 7],
        ["Tata", "Punch", "2024", 2024, SU, sSU, ICE, "FWD", "#C8102E", "India", "The Punch: a compact SUV with a 1.2-litre Revotron engine and a 5-star safety rating.", "1.2L naturally aspirated I3", "88 hp", "5-speed manual", 5],
        ["Tata", "Curvv", "2024", 2024, SU, sSU, ICE, "FWD", "#F4F7FA", "India", "The Curvv: a coupe-SUV with a 1.2-litre turbo and a 5-star safety rating.", "1.2L turbocharged I3", "120 hp", "7-speed dual-clutch", 5],
        ["Tata", "Tiago", "2024", 2024, HA, sS, ICE, "FWD", "#525C68", "India", "The Tiago: a 1.2-litre Revotron hatchback that is India's safety-conscious city car.", "1.2L naturally aspirated I3", "86 hp", "5-speed manual", 5],
        ["Tata", "Nano", "2015", 2015, HA, sS, ICE, "RWD", "#F4F7FA", "India", "The Nano: the world's most affordable car, a rear-engine city runabout with a 624 cc twin.", "0.6L naturally aspirated I2", "37 hp", "4-speed manual", 4],
        ["Tata", "Prima 5530.S (Heavy Lorry)", "2024", 2024, LT, sLH, DH, "RWD", "#1E232A", "India", "The Prima 5530.S: a 12.6-litre diesel heavy lorry built for Indian long-haul freight.", "12.6L turbo diesel I6", "530 hp", "12-speed manual", 3],
        ["Mahindra", "Thar", "2024", 2024, SU, sSU, ICE, "4WD", "#1F8A5B", "India", "The Thar: a 2.0-litre turbo, 4WD and a silhouette that is pure off-road iconography.", "2.0L turbocharged I4", "150 hp", "6-speed automatic", 4],
        ["Mahindra", "Scorpio-N", "2024", 2024, SU, sSU, DH, "4WD", "#1E232A", "India", "The Scorpio-N: a 2.2-litre diesel, 4XPLOR terrain modes and a 7-seat body-on-frame SUV.", "2.2L turbo diesel I4", "175 hp", "6-speed automatic", 7],
        ["Mahindra", "XUV700", "2024", 2024, SU, sSU, ICE, "AWD", "#00C8F0", "India", "The XUV700: a 2.0-litre turbo, ADAS Level 2 and a 7-seat cabin with a panoramic skyroof.", "2.0L turbocharged I4", "200 hp", "6-speed automatic", 7],
        ["Mahindra", "Bolero", "2024", 2024, SU, sSU, DH, "RWD", "#C97A10", "India", "The Bolero: a 1.5-litre diesel, body-on-frame toughness and the rural workhorse of India.", "1.5L turbo diesel I4", "75 hp", "5-speed manual", 7],
        ["Mahindra", "XUV 3XO", "2024", 2024, SU, sSU, ICE, "FWD", "#F4F7FA", "India", "The XUV 3XO: a 1.2-litre turbo compact SUV with Level 2 ADAS and a 5-star safety rating.", "1.2L turbocharged I3", "130 hp", "6-speed automatic", 5],
        ["Mahindra", "Roxor", "2024", 2024, SU, sSU, DH, "4WD", "#525C68", "India", "The Roxor: a 2.2-litre diesel, steel body and a 4WD off-roader built for trails.", "2.2L turbo diesel I4", "134 hp", "5-speed manual", 4],
        ["Mahindra", "XEV 9e", "2024", 2024, EV, sSU, EVp, "FWD", "#00C8F0", "India", "The XEV 9e: Mahindra's electric SUV with a 79 kWh battery and 656 km of range.", "Single-motor electric", "286 hp", "Single-speed", 5],
        ["Maruti Suzuki", "Swift", "2024", 2024, HA, sS, ICE, "FWD", "#C8102E", "India", "The Swift: a 1.2-litre Z12E engine, hybrid assist and the hatchback India loves most.", "1.2L naturally aspirated I3", "82 hp", "5-speed manual", 5],
        ["Maruti Suzuki", "Baleno", "2024", 2024, HA, sS, ICE, "FWD", "#F4F7FA", "India", "The Baleno: a 1.2-litre DualJet hatchback with a premium cabin and strong fuel economy.", "1.2L naturally aspirated I3", "90 hp", "5-speed manual", 5],
        ["Maruti Suzuki", "Brezza", "2024", 2024, SU, sSU, ICE, "FWD", "#525C68", "India", "The Brezza: a 1.5-litre DualJet compact SUV with a sunroof and hybrid assist.", "1.5L naturally aspirated I4", "103 hp", "6-speed automatic", 5],
        ["Maruti Suzuki", "Ertiga", "2024", 2024, LU, sV, ICE, "FWD", "#1F8A5B", "India", "The Ertiga: a 1.5-litre DualJet six-seater that is India's family MPV benchmark.", "1.5L naturally aspirated I4", "103 hp", "6-speed automatic", 6],
        ["Maruti Suzuki", "Grand Vitara", "2024", 2024, SU, sSU, ICE, "AWD", "#1E232A", "India", "The Grand Vitara: a 1.5-litre hybrid SUV with ALLGRIP Select AWD and a panoramic sunroof.", "1.5L hybrid I4", "103 hp", "6-speed automatic", 5],
        ["Maruti Suzuki", "Dzire", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "India", "The Dzire: a 1.2-litre Z12E compact sedan that is India's fleet favourite.", "1.2L naturally aspirated I3", "82 hp", "5-speed manual", 5],
        ["Force", "Gurkha", "2024", 2024, SU, sSU, DH, "4WD", "#1F8A5B", "India", "The Gurkha: a 2.6-litre diesel, 4WD with diff locks and a boxy off-road silhouette.", "2.6L turbo diesel I4", "91 hp", "5-speed manual", 4],
        ["Hindustan", "Ambassador", "1975", 1975, VI, sS, ICE, "RWD", "#F4F7FA", "India", "The Ambassador: India's official car for decades, a 1.8-litre four in a stately British shape.", "1.8L naturally aspirated I4", "75 hp", "4-speed manual", 5],
        ["Premier", "Padmini", "1976", 1976, VI, sS, ICE, "RWD", "#C8102E", "India", "The Padmini: a Fiat 124-derived sedan built in India, a 1.2-litre four and round headlamps.", "1.2L naturally aspirated I4", "60 hp", "4-speed manual", 5],
        ["Tata","Telcoline 207 single-cab pick-up","2012",2012,"sedan","sedan","Diesel Heavy","FWD","#4B5563","India","The 2012 Tata Telcoline 207 single-cab pick-up: 3.0L turbo diesel (186 hp), 5-speed manual with FWD. Listed in Kenya around KES 650,000.","3.0L turbo diesel","186 hp","5-speed manual",5],
        ["Tata","Xenon","2015",2015,"sedan","sedan","ICE","FWD","#4B5563","India","The 2015 Tata Xenon: 2.2L turbo diesel (136 hp), 5-speed manual with FWD. Listed in Kenya around KES 880,000.","2.2L turbo diesel","136 hp","5-speed manual",5],
        ["Tata","Xenon Pick-up","2015",2015,"sedan","sedan","Diesel Heavy","FWD","#4B5563","India","The 2015 Tata Xenon Pick-up: 3.0L turbo diesel (186 hp), 5-speed manual with FWD. Listed in Kenya around KES 850,000.","3.0L turbo diesel","186 hp","5-speed manual",5]
    ];
})();
