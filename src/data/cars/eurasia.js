/* Project Car Yard — Eurasia roster (25 vehicles). */
(function () {
    'use strict';
    var SU = 'suv_offroad', SE = 'sedan', VI = 'vintage', LT = 'lorry_truck', LU = 'luxury', SC = 'supercar', PU = 'pickup';
    var sSU = 'suv_offroad', sS = 'sedan', sVC = 'vintage_classic', sLH = 'lorry_heavy', sLC = 'lorry_cabover', sSC = 'supercar', sP = 'pickup';
    var ICE = 'ICE', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData.eurasia = [
        ["Lada", "Niva Legend", "2024", 2024, SU, sSU, ICE, "4WD", "#1F8A5B", "Russia", "The Niva Legend: a 1.7-litre four, permanent 4WD and a silhouette unchanged since 1977.", "1.7L naturally aspirated I4", "83 hp", "5-speed manual", 4],
        ["Lada", "Niva Travel", "2024", 2024, SU, sSU, ICE, "4WD", "#525C68", "Russia", "The Niva Travel: a modernized Niva with a 1.7-litre engine and updated interior.", "1.7L naturally aspirated I4", "83 hp", "5-speed manual", 5],
        ["Lada", "2101 (Zhiguli)", "1970", 1970, VI, sS, ICE, "RWD", "#F4F7FA", "Russia", "The 2101 Zhiguli: a Fiat 124-derived sedan that motorized the Soviet Union.", "1.2L naturally aspirated I4", "62 hp", "4-speed manual", 5],
        ["Lada", "2105", "1979", 1979, VI, sS, ICE, "RWD", "#C8102E", "Russia", "The 2105: a boxy Zhiguli sedan with a 1.5-litre engine and a long production run.", "1.5L naturally aspirated I4", "71 hp", "4-speed manual", 5],
        ["Lada", "2107", "1982", 1982, VI, sS, ICE, "RWD", "#1E232A", "Russia", "The 2107: the last classic Zhiguli, a 1.6-litre sedan with chrome trim.", "1.6L naturally aspirated I4", "75 hp", "5-speed manual", 5],
        ["Lada", "Vesta SW Cross", "2024", 2024, SU, sSU, ICE, "FWD", "#00C8F0", "Russia", "The Vesta SW Cross: a 1.8-litre crossover wagon with raised ride height.", "1.8L naturally aspirated I4", "122 hp", "5-speed manual", 5],
        ["Lada", "Granta", "2024", 2024, SE, sS, ICE, "FWD", "#F4F7FA", "Russia", "The Granta: a 1.6-litre sedan that is Russia's best-selling car.", "1.6L naturally aspirated I4", "90 hp", "5-speed manual", 5],
        ["Lada", "Largus", "2024", 2024, LU, sSU, ICE, "FWD", "#525C68", "Russia", "The Largus: a seven-seat wagon with a 1.6-litre engine, Russia's family workhorse.", "1.6L naturally aspirated I4", "90 hp", "5-speed manual", 7],
        ["UAZ", "469/Hunter", "2024", 2024, SU, sSU, ICE, "4WD", "#1F8A5B", "Russia", "The UAZ-469 Hunter: a 2.7-litre engine, solid axles and a military off-road silhouette.", "2.7L naturally aspirated I4", "128 hp", "5-speed manual", 5],
        ["UAZ", "452 (Bukhanka)", "1977", 1977, VI, sVC, ICE, "4WD", "#F4F7FA", "Russia", "The UAZ-452 Bukhanka: a loaf-shaped 4WD van that has served Russia since 1965.", "2.4L naturally aspirated I4", "75 hp", "4-speed manual", 7],
        ["UAZ", "Patriot", "2024", 2024, SU, sSU, DH, "4WD", "#1E232A", "Russia", "The UAZ Patriot: a 2.3-litre diesel SUV with a frame chassis and 4WD.", "2.3L turbo diesel I4", "150 hp", "6-speed automatic", 5],
        ["GAZ", "21 Volga", "1963", 1963, VI, sS, ICE, "RWD", "#F4F7FA", "Russia", "The GAZ-21 Volga: a 2.4-litre sedan with a deer hood ornament, the Soviet executive car.", "2.4L naturally aspirated I4", "75 hp", "3-speed manual", 5],
        ["GAZ", "24 Volga", "1968", 1968, VI, sS, ICE, "RWD", "#525C68", "Russia", "The GAZ-24 Volga: a 2.4-litre sedan that served as the Soviet official car.", "2.4L naturally aspirated I4", "95 hp", "4-speed manual", 5],
        ["GAZ", "GAZelle Next", "2024", 2024, LT, sLC, DH, "RWD", "#F4F7FA", "Russia", "The GAZelle Next: a 2.8-litre diesel light lorry that is Russia's delivery backbone.", "2.8L turbo diesel I4", "150 hp", "5-speed manual", 3],
        ["KamAZ", "43118 (6x6)", "2024", 2024, LT, sLH, DH, "6x6", "#1F8A5B", "Russia", "The KamAZ-43118: a 6x6 diesel lorry with a 10.85-litre V8 for military and off-road haulage.", "10.85L diesel V8", "360 hp", "10-speed manual", 3],
        ["KamAZ", "54901 (Prime Mover)", "2024", 2024, LT, sLH, DH, "RWD", "#1E232A", "Russia", "The KamAZ-54901: a 12-litre diesel prime mover for long-haul freight.", "12.0L turbo diesel I6", "450 hp", "12-speed AMT", 3],
        ["Moskvitch", "412", "1966", 1966, VI, sS, ICE, "RWD", "#C8102E", "Russia", "The Moskvitch 412: a 1.5-litre sedan with an aluminium engine, a Soviet classic.", "1.5L naturally aspirated I4", "75 hp", "4-speed manual", 5],
        ["Moskvitch", "3", "2024", 2024, SU, sSU, ICE, "FWD", "#F4F7FA", "Russia", "The Moskvitch 3: a 1.5-litre turbo crossover reviving the Moskvitch badge.", "1.5L turbocharged I4", "150 hp", "6-speed automatic", 5],
        ["Aurus", "Senat", "2024", 2024, LU, sS, ICE, "AWD", "#1E232A", "Russia", "The Aurus Senat: a 4.4-litre V8 flagship sedan built for Russian officials.", "4.4L twin-turbo V8", "598 hp", "9-speed automatic", 5],
        ["Aurus", "Komendant", "2024", 2024, LU, sSU, ICE, "AWD", "#525C68", "Russia", "The Aurus Komendant: a 4.4-litre V8 luxury SUV, the Senat's off-road sibling.", "4.4L twin-turbo V8", "598 hp", "9-speed automatic", 7],
        ["ZIL", "130 (Classic Lorry)", "1966", 1966, VI, sLH, ICE, "RWD", "#1F8A5B", "Russia", "The ZIL-130: a 6.0-litre V8 classic lorry that hauled the Soviet economy.", "6.0L V8", "150 hp", "5-speed manual", 3],
        ["Ural", "4320 (Off-Road Lorry)", "2024", 2024, LT, sLH, DH, "6x6", "#525C68", "Russia", "The Ural-4320: a 6x6 diesel lorry with a 11.15-litre V8 for extreme off-road haulage.", "11.15L diesel V8", "230 hp", "5-speed manual", 3],
        ["ZAZ", "965 Zaporozhets", "1960", 1960, VI, sS, ICE, "RWD", "#C8102E", "Ukraine", "The ZAZ-965 Zaporozhets: a rear-engine 0.9-litre sedan, the Soviet people's car.", "0.9L air-cooled V4", "27 hp", "4-speed manual", 4],
        ["KrAZ", "255B (Heavy Truck)", "1967", 1967, VI, sLH, DH, "6x6", "#1F8A5B", "Ukraine", "The KrAZ-255B: a 14.86-litre diesel heavy truck with 6x6 drive for extreme terrain.", "14.86L diesel V8", "240 hp", "5-speed manual", 3],
        ["Marussia", "B2", "2010", 2010, SC, sSC, ICE, "RWD", "#1E232A", "Russia", "The Marussia B2: a Russian supercar with a 3.6-litre V6 and a 0.25 Cd drag coefficient.", "3.6L turbocharged V6", "420 hp", "6-speed automatic", 2]
    ];
})();
