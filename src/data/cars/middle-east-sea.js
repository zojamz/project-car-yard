/* Project Car Yard — Middle East & SEA roster (25 vehicles). */
(function () {
    'use strict';
    var SE = 'sedan', SU = 'suv_offroad', EV = 'ev', SC = 'supercar', VI = 'vintage', HA = 'hatch', LU = 'luxury';
    var sS = 'sedan', sSU = 'suv_offroad', sSC = 'supercar', sVC = 'vintage_classic';
    var ICE = 'ICE', EVp = 'EV', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData['middle-east-sea'] = [
        ["Proton", "Saga", "2024", 2024, SE, sS, ICE, "FWD", "#C8102E", "Malaysia", "The Saga: Malaysia's national car, a 1.3-litre sedan that has sold millions.", "1.3L naturally aspirated I4", "95 hp", "4-speed automatic", 5],
        ["Proton", "Wira", "1993", 1993, VI, sS, ICE, "FWD", "#F4F7FA", "Malaysia", "The Wira: a 1.5-litre sedan that was Proton's first fully indigenous model.", "1.5L naturally aspirated I4", "91 hp", "5-speed manual", 5],
        ["Proton", "Satria Neo R3", "2011", 2011, HA, sS, ICE, "FWD", "#C8102E", "Malaysia", "The Satria Neo R3: a 1.6-litre hatchback with R3 Motorsport tuning.", "1.6L naturally aspirated I4", "110 hp", "5-speed manual", 5],
        ["Proton", "X50", "2024", 2024, SU, sSU, ICE, "FWD", "#1E232A", "Malaysia", "The X50: a 1.5-litre turbo SUV based on the Geely Binyue, Proton's best seller.", "1.5L turbocharged I3", "150 hp", "7-speed dual-clutch", 5],
        ["Proton", "X70", "2024", 2024, SU, sSU, ICE, "FWD", "#525C68", "Malaysia", "The X70: a 1.8-litre turbo SUV based on the Geely Boyue, Proton's flagship.", "1.8L turbocharged I4", "184 hp", "7-speed dual-clutch", 5],
        ["Proton", "S70", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "Malaysia", "The S70: a 1.5-litre turbo sedan based on the Geely Emgrand.", "1.5L turbocharged I3", "150 hp", "7-speed dual-clutch", 5],
        ["Perodua", "Myvi", "2024", 2024, HA, sS, ICE, "FWD", "#00C8F0", "Malaysia", "The Myvi: Malaysia's best-selling car, a 1.5-litre hatchback with a 5-star safety rating.", "1.5L naturally aspirated I4", "103 hp", "CVT", 5],
        ["Perodua", "Bezza", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "Malaysia", "The Bezza: a 1.3-litre compact sedan, Malaysia's fuel-economy champion.", "1.3L naturally aspirated I4", "95 hp", "CVT", 5],
        ["Perodua", "Ativa", "2024", 2024, SU, sSU, ICE, "FWD", "#C8102E", "Malaysia", "The Ativa: a 1.0-litre turbo compact SUV with a 5-star safety rating.", "1.0L turbocharged I3", "98 hp", "CVT", 5],
        ["Perodua", "Alza", "2024", 2024, LU, sSU, ICE, "FWD", "#525C68", "Malaysia", "The Alza: a seven-seat MPV with a 1.5-litre engine, Malaysia's family favourite.", "1.5L naturally aspirated I4", "103 hp", "CVT", 7],
        ["VinFast", "VF 3", "2024", 2024, EV, sSU, EVp, "RWD", "#00C8F0", "Vietnam", "The VF 3: a compact electric SUV with a 210 km range, Vietnam's city EV.", "Single-motor electric", "43 hp", "Single-speed", 4],
        ["VinFast", "VF 5", "2024", 2024, EV, sSU, EVp, "FWD", "#F4F7FA", "Vietnam", "The VF 5: a compact electric SUV with a 318 km range and a 5-star safety ambition.", "Single-motor electric", "134 hp", "Single-speed", 5],
        ["VinFast", "VF 6", "2024", 2024, EV, sSU, EVp, "FWD", "#525C68", "Vietnam", "The VF 6: a mid-size electric SUV with a 399 km range.", "Single-motor electric", "201 hp", "Single-speed", 5],
        ["VinFast", "VF 7", "2024", 2024, EV, sSU, EVp, "AWD", "#1E232A", "Vietnam", "The VF 7: a mid-size electric SUV with a 450 km range and dual-motor AWD.", "Dual-motor electric", "349 hp", "Single-speed", 5],
        ["VinFast", "VF 8", "2024", 2024, EV, sSU, EVp, "AWD", "#C8102E", "Vietnam", "The VF 8: a mid-size electric SUV with a 456 km range and a 402 hp dual-motor.", "Dual-motor electric", "402 hp", "Single-speed", 5],
        ["VinFast", "VF 9", "2024", 2024, EV, sSU, EVp, "AWD", "#1E232A", "Vietnam", "The VF 9: a three-row electric SUV with a 423 km range and 402 hp.", "Dual-motor electric", "402 hp", "Single-speed", 7],
        ["Togg", "T10X", "2024", 2024, EV, sSU, EVp, "AWD", "#C8102E", "Turkey", "The T10X: Turkey's first domestic EV, a C-segment SUV with a 523 km range.", "Dual-motor electric", "435 hp", "Single-speed", 5],
        ["Togg", "T10F", "2024", 2024, EV, sS, EVp, "RWD", "#F4F7FA", "Turkey", "The T10F: a fastback electric sedan with a 600 km range, Togg's second model.", "Single-motor electric", "218 hp", "Single-speed", 5],
        ["Anadol", "A1", "1978", 1978, VI, sS, ICE, "RWD", "#F4F7FA", "Turkey", "The Anadol A1: Turkey's first domestic car, a 1.3-litre sedan with a fibreglass body.", "1.3L naturally aspirated I4", "63 hp", "4-speed manual", 5],
        ["W Motors", "Lykan HyperSport", "2013", 2013, SC, sSC, ICE, "RWD", "#1E232A", "UAE", "The Lykan HyperSport: a Dubai hypercar with a 3.7-litre flat-six and 770 hp.", "3.7L twin-turbo flat-6", "770 hp", "6-speed dual-clutch", 2],
        ["W Motors", "Fenyr SuperSport", "2018", 2018, SC, sSC, ICE, "RWD", "#C8102E", "UAE", "The Fenyr SuperSport: a Dubai supercar with a 4.0-litre twin-turbo V8 and 900 hp.", "4.0L twin-turbo V8", "900 hp", "7-speed dual-clutch", 2],
        ["Zarooq", "SandRacer 500GT", "2017", 2017, SU, sSU, ICE, "RWD", "#C97A10", "UAE", "The SandRacer 500GT: a Dubai-built desert racer with a 6.2-litre V8 and 525 hp.", "6.2L naturally aspirated V8", "525 hp", "6-speed sequential", 2],
        ["Iran Khodro", "Tara", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "Iran", "The Tara: a 1.6-litre sedan from Iran Khodro, Iran's national car maker.", "1.6L naturally aspirated I4", "113 hp", "6-speed automatic", 5],
        ["Saipa", "Shahin", "2024", 2024, SE, sS, ICE, "FWD", "#525C68", "Iran", "The Shahin: a 1.5-litre turbo sedan from Saipa, Iran's second car maker.", "1.5L turbocharged I4", "110 hp", "CVT", 5],
        ["Pindad", "Maung", "2024", 2024, SU, sSU, DH, "4WD", "#1F8A5B", "Indonesia", "The Pindad Maung: an Indonesian 4WD military SUV with a 2.4-litre diesel.", "2.4L turbo diesel I4", "136 hp", "6-speed manual", 5]
    ];
})();
