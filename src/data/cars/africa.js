/* Project Car Yard — Africa roster (10 vehicles). */
(function () {
    'use strict';
    var SU = 'suv_offroad', EV = 'ev', SE = 'sedan', SC = 'supercar', BC = 'bus_coach', PU = 'pickup', HA = 'hatch';
    var sSU = 'suv_offroad', sS = 'sedan', sSC = 'supercar', sBC = 'bus_coach', sP = 'pickup', sC = 'coupe';
    var ICE = 'ICE', EVp = 'EV', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData.africa = [
        ["Mobius", "II", "2016", 2016, SU, sSU, ICE, "FWD", "#C97A10", "Kenya", "The Mobius II: Kenya's first locally assembled car, a 1.5-litre four in a rugged SUV shape.", "1.5L naturally aspirated I4", "100 hp", "5-speed manual", 5],
        ["Kiira", "EV", "2024", 2024, EV, sS, EVp, "FWD", "#00C8F0", "Uganda", "The Kiira EV: Uganda's first electric car, built by Kiira Motors Corporation in Jinja.", "Single-motor electric", "120 hp", "Single-speed", 5],
        ["Kiira", "EVS", "2024", 2024, EV, sSU, EVp, "AWD", "#1F8A5B", "Uganda", "The Kiira EVS: an electric SUV prototype from Uganda's Kiira Motors Corporation.", "Dual-motor electric", "200 hp", "Single-speed", 5],
        ["Kayoola", "Coach", "2024", 2024, BC, sBC, DH, "RWD", "#F4F7FA", "Uganda", "The Kayoola Coach: a diesel bus assembled in Uganda by Kayoola Motors.", "3.0L turbo diesel I4", "150 hp", "6-speed manual", 30],
        ["Wallys", "Iris", "2024", 2024, SU, sSU, ICE, "FWD", "#C8102E", "Tunisia", "The Wallys Iris: a 1.2-litre turbo crossover assembled in Tunisia by Wallyscar.", "1.2L turbocharged I3", "110 hp", "5-speed manual", 5],
        ["Paramount", "Marauder", "2024", 2024, SU, sSU, DH, "4WD", "#1F8A5B", "South Africa", "The Paramount Marauder: a mine-resistant MRAP built in South Africa with a 6.7-litre diesel.", "6.7L turbo diesel V8", "300 hp", "6-speed automatic", 10],
        ["Birkin", "S3 Roadster", "2024", 2024, SC, sC, ICE, "RWD", "#C8102E", "South Africa", "The Birkin S3 Roadster: a Lotus Seven-inspired roadster built in South Africa.", "2.0L naturally aspirated I4", "180 hp", "5-speed manual", 2],
        ["Perana", "Z-One", "2009", 2009, SC, sC, ICE, "RWD", "#1E232A", "South Africa", "The Perana Z-One: a South African supercar with a 5.0-litre V8 and carbon body.", "5.0L V8", "440 hp", "6-speed manual", 2],
        ["Optimal Energy", "Joule", "2012", 2012, EV, sS, EVp, "FWD", "#00C8F0", "South Africa", "The Optimal Energy Joule: South Africa's first electric car, a 1.6-litre EV hatchback.", "Single-motor electric", "68 hp", "Single-speed", 5],
        ["Volkswagen", "Polo Vivo", "2024", 2024, HA, sS, ICE, "FWD", "#F4F7FA", "South Africa", "The Polo Vivo: a 1.4-litre hatchback built in Uitenhage, South Africa's best-selling car.", "1.4L naturally aspirated I4", "84 hp", "5-speed manual", 5]
    ];
})();
