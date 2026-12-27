/* Project Car Yard — Australia roster (24 vehicles). */
(function () {
    'use strict';
    var MU = 'muscle', VI = 'vintage', SE = 'sedan', SU = 'suv_offroad', SC = 'supercar', PU = 'pickup';
    var sM = 'muscle', sS = 'sedan', sVC = 'vintage_classic', sC = 'coupe', sSU = 'suv_offroad', sP = 'pickup', sSC = 'supercar';
    var ICE = 'ICE';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData.australia = [
        ["Holden", "Commodore VF SS-V Redline", "2017", 2017, SE, sS, ICE, "RWD", "#C8102E", "Australia", "The VF SS-V Redline: a 6.2-litre LS3 V8, six-speed manual and the last Aussie-built Commodore.", "6.2L V8", "304 hp", "6-speed manual", 5],
        ["Holden", "Commodore VL Turbo", "1987", 1987, VI, sS, ICE, "RWD", "#F4F7FA", "Australia", "The VL Turbo: a turbocharged 3.0-litre straight-six that made the VL a sleeper icon.", "3.0L turbocharged I6", "150 hp", "5-speed manual", 5],
        ["Holden", "Monaro HK GTS 327", "1968", 1968, MU, sM, ICE, "RWD", "#C97A10", "Australia", "The Monaro HK GTS 327: a 5.4-litre V8 coupe and the birth of the Aussie muscle car.", "5.4L V8", "250 hp", "4-speed manual", 4],
        ["Holden", "Monaro CV8", "2004", 2004, MU, sM, ICE, "RWD", "#1E232A", "Australia", "The Monaro CV8: a 5.7-litre LS1 V8 coupe that became the Pontiac GTO in America.", "5.7L V8", "235 hp", "6-speed manual", 4],
        ["Holden", "Torana A9X", "1979", 1979, MU, sM, ICE, "RWD", "#F4F7FA", "Australia", "The Torana A9X: a homologation special with a 5.0-litre V8 and flared guards. Bathurst royalty.", "5.0L V8", "220 hp", "4-speed manual", 4],
        ["Holden", "Statesman Caprice", "2015", 2015, SE, sS, ICE, "RWD", "#1E232A", "Australia", "The Statesman Caprice: a 6.0-litre V8 flagship sedan with a long-wheelbase cabin.", "6.0L V8", "270 hp", "6-speed automatic", 5],
        ["Holden", "HQ Kingswood", "1972", 1972, VI, sS, ICE, "RWD", "#C97A10", "Australia", "The HQ Kingswood: a 5.3-litre V8 sedan that defined 1970s Australian motoring.", "5.3L V8", "200 hp", "3-speed automatic", 6],
        ["Holden", "FJ Special (1953)", "1953", 1953, VI, sVC, ICE, "RWD", "#F4F7FA", "Australia", "The FJ Special: Australia's first mass-produced car, a 2.2-litre six in a post-war shape.", "2.2L naturally aspirated I6", "60 hp", "3-speed manual", 6],
        ["Holden", "Sandman Panel Van", "1974", 1974, VI, sVC, ICE, "RWD", "#C8102E", "Australia", "The Sandman panel van: a 5.0-litre V8, side windows and the surf culture icon of the 1970s.", "5.0L V8", "200 hp", "4-speed manual", 2],
        ["Holden", "Ute SS", "2015", 2015, PU, sP, ICE, "RWD", "#525C68", "Australia", "The Ute SS: a 6.0-litre V8 pickup with a sporty chassis and a tray built for work and play.", "6.0L V8", "270 hp", "6-speed manual", 2],
        ["Ford", "Falcon XY GT-HO Phase III", "1971", 1971, MU, sM, ICE, "RWD", "#C8102E", "Australia", "The XY GT-HO Phase III: a 351 Cleveland V8 and the most famous muscle car in Australian history.", "5.8L V8", "300 hp", "4-speed manual", 4],
        ["Ford", "XB GT Coupe", "1973", 1973, MU, sM, ICE, "RWD", "#F4F7FA", "Australia", "The XB GT Coupe: a 351 Cleveland V8 hardtop and the Mad Max interceptor's ancestor.", "5.8L V8", "260 hp", "4-speed manual", 4],
        ["Ford", "BA/BF XR6 Turbo", "2005", 2005, SE, sS, ICE, "RWD", "#00C8F0", "Australia", "The XR6 Turbo: a 4.0-litre turbo straight-six with 245 kW and a chassis that embarrassed V8s.", "4.0L turbocharged I6", "329 hp", "6-speed manual", 5],
        ["Ford", "FG X XR8", "2016", 2016, SE, sS, ICE, "RWD", "#1E232A", "Australia", "The FG X XR8: a 5.0-litre supercharged Coyote V8 and the last Falcon built in Australia.", "5.0L supercharged V8", "335 hp", "6-speed manual", 5],
        ["FPV", "GT-F 351", "2014", 2014, SE, sS, ICE, "RWD", "#C97A10", "Australia", "The GT-F 351: a supercharged 5.0-litre V8 with 351 kW. FPV's final farewell.", "5.0L supercharged V8", "471 hp", "6-speed manual", 5],
        ["Ford", "Territory Titanium", "2014", 2014, SU, sSU, ICE, "AWD", "#525C68", "Australia", "The Territory Titanium: a 2.7-litre diesel SUV with seven seats and Aussie-tuned handling.", "2.7L turbo diesel V6", "190 hp", "6-speed automatic", 7],
        ["Chrysler", "Valiant Charger R/T E49", "1971", 1971, MU, sM, ICE, "RWD", "#C8102E", "Australia", "The Charger R/T E49: a 340 Hemi six-pack and the most collectible Valiant ever built.", "5.6L V6", "302 hp", "4-speed manual", 4],
        ["Chrysler", "Valiant Pacer", "1972", 1972, VI, sS, ICE, "RWD", "#F4F7FA", "Australia", "The Valiant Pacer: a 265 Hemi six with triple carburettors and a Bathurst pedigree.", "4.3L naturally aspirated I6", "203 hp", "4-speed manual", 5],
        ["Leyland", "P76", "1974", 1974, VI, sS, ICE, "RWD", "#C97A10", "Australia", "The P76: Leyland's wedge-shaped executive sedan, a 4.4-litre V8 and a design award winner.", "4.4L V8", "200 hp", "4-speed manual", 5],
        ["HSV", "Senator Signature", "2015", 2015, SE, sS, ICE, "RWD", "#1E232A", "Australia", "The Senator Signature: a 6.2-litre LS3 V8 flagship sedan with HSV-tuned luxury.", "6.2L V8", "304 hp", "6-speed automatic", 5],
        ["HDT", "VK SS Group A", "1986", 1986, MU, sM, ICE, "RWD", "#C8102E", "Australia", "The VK SS Group A: Peter Brock's homologation special with a 5.0-litre V8 and Group A racing DNA.", "5.0L V8", "190 hp", "5-speed manual", 5],
        ["Elfin", "MS8 Streamliner", "2006", 2006, SC, sSC, ICE, "RWD", "#F4F7FA", "Australia", "The MS8 Streamliner: a 5.7-litre LS1 V8 in a 900 kg roadster. Australia's fastest road car.", "5.7L V8", "320 hp", "6-speed manual", 2],
        ["Bolwell", "Nagari", "2008", 2008, SC, sSC, ICE, "RWD", "#00C8F0", "Australia", "The Nagari: a mid-engine 3.5-litre V6 sports car from Melbourne's Bolwell Cars.", "3.5L naturally aspirated V6", "280 hp", "6-speed manual", 2],
        ["Brabham", "BT62", "2019", 2019, SC, sSC, ICE, "RWD", "#1E232A", "Australia", "The BT62: a 5.4-litre V8 track car with 700 hp and a carbon monocoque. Brabham's return.", "5.4L naturally aspirated V8", "700 hp", "6-speed sequential", 2]
    ];
})();
