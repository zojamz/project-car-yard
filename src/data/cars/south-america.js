/* Project Car Yard — South & Latin America roster (25 vehicles). */
(function () {
    'use strict';
    var VI = 'vintage', SU = 'suv_offroad', PU = 'pickup', SE = 'sedan', HA = 'hatch', MU = 'muscle', SC = 'supercar';
    var sVC = 'vintage_classic', sS = 'sedan', sP = 'pickup', sSU = 'suv_offroad', sC = 'coupe', sM = 'muscle', sSC = 'supercar';
    var ICE = 'ICE', DH = 'Diesel Heavy';
    window.NyumbaRegionData = window.NyumbaRegionData || {};
    window.NyumbaRegionData['south-america'] = [
        ["Volkswagen", "SP2", "1973", 1973, VI, sC, ICE, "RWD", "#C8102E", "Brazil", "The SP2: a Brazilian-designed sports coupe with a 1.7-litre flat-four. A national icon.", "1.7L air-cooled flat-4", "65 hp", "4-speed manual", 2],
        ["Volkswagen", "Gol GTi", "1989", 1989, VI, sS, ICE, "FWD", "#F4F7FA", "Brazil", "The Gol GTi: a 2.0-litre fuel-injected hot hatch that defined Brazilian performance in the 1980s.", "2.0L fuel-injected I4", "112 hp", "5-speed manual", 5],
        ["Volkswagen", "Brasília", "1973", 1973, VI, sS, ICE, "RWD", "#C97A10", "Brazil", "The Brasília: a rear-engine hatchback with a 1.6-litre flat-four, built for Brazilian roads.", "1.6L air-cooled flat-4", "65 hp", "4-speed manual", 5],
        ["Volkswagen", "Saveiro", "2024", 2024, PU, sP, ICE, "FWD", "#F4F7FA", "Brazil", "The Saveiro: a compact pickup with a 1.6-litre engine, Brazil's workhorse for decades.", "1.6L naturally aspirated I4", "104 hp", "5-speed manual", 2],
        ["Volkswagen", "Nivus", "2024", 2024, SU, sSU, ICE, "FWD", "#00C8F0", "Brazil", "The Nivus: a 1.0-litre turbo crossover coupe built in Brazil for Latin American markets.", "1.0L turbocharged I3", "128 hp", "6-speed automatic", 5],
        ["Volkswagen", "Kombi Last Edition", "2013", 2013, VI, sVC, ICE, "RWD", "#F4F7FA", "Brazil", "The Kombi Last Edition: the final air-cooled Kombi, a 1.6-litre flat-four farewell.", "1.6L air-cooled flat-4", "65 hp", "4-speed manual", 9],
        ["Fiat", "Strada", "2024", 2024, PU, sP, ICE, "FWD", "#C8102E", "Brazil", "The Strada: a compact pickup with a 1.3-litre engine, Brazil's best-selling pickup.", "1.3L naturally aspirated I4", "107 hp", "5-speed manual", 2],
        ["Fiat", "Toro", "2024", 2024, PU, sP, DH, "FWD", "#1E232A", "Brazil", "The Toro: a 2.0-litre diesel pickup with a monocoque body and 4WD options.", "2.0L turbo diesel I4", "170 hp", "9-speed automatic", 5],
        ["Fiat", "Pulse Abarth", "2024", 2024, SU, sSU, ICE, "FWD", "#C8102E", "Brazil", "The Pulse Abarth: a 1.3-litre turbo crossover with 185 hp and Abarth tuning.", "1.3L turbocharged I4", "185 hp", "6-speed automatic", 5],
        ["Fiat", "Fastback", "2024", 2024, SU, sSU, ICE, "FWD", "#525C68", "Brazil", "The Fastback: a 1.3-litre turbo crossover coupe with a sloping roofline.", "1.3L turbocharged I4", "185 hp", "6-speed automatic", 5],
        ["Fiat", "Uno Mille", "1990", 1990, VI, sS, ICE, "FWD", "#F4F7FA", "Brazil", "The Uno Mille: a 1.0-litre hatchback that motorized Brazil in the 1980s and 1990s.", "1.0L naturally aspirated I4", "50 hp", "5-speed manual", 5],
        ["Chevrolet", "Opala SS", "1973", 1973, MU, sM, ICE, "RWD", "#C8102E", "Brazil", "The Opala SS: a 4.1-litre straight-six muscle coupe, Brazil's answer to the Mustang.", "4.1L naturally aspirated I6", "140 hp", "4-speed manual", 4],
        ["Chevrolet", "Chevette", "1979", 1979, VI, sS, ICE, "RWD", "#F4F7FA", "Brazil", "The Chevette: a 1.6-litre rear-drive sedan that was Brazil's best-selling car of the 1980s.", "1.6L naturally aspirated I4", "71 hp", "4-speed manual", 5],
        ["Chevrolet", "Onix RS", "2024", 2024, HA, sS, ICE, "FWD", "#1E232A", "Brazil", "The Onix RS: a 1.0-litre turbo hatchback with sporty RS trim, Brazil's top seller.", "1.0L turbocharged I3", "116 hp", "6-speed automatic", 5],
        ["Chevrolet", "Montana", "2024", 2024, PU, sP, ICE, "FWD", "#525C68", "Brazil", "The Montana: a 1.2-litre turbo pickup with a crew cab and a 500-litre bed.", "1.2L turbocharged I3", "133 hp", "6-speed automatic", 5],
        ["Renault", "Duster Oroch", "2024", 2024, PU, sP, ICE, "FWD", "#C97A10", "Brazil", "The Duster Oroch: a 1.3-litre turbo pickup with a double cab and a 650-litre bed.", "1.3L turbocharged I4", "170 hp", "6-speed manual", 5],
        ["Renault", "Kardian", "2024", 2024, SU, sSU, ICE, "FWD", "#F4F7FA", "Brazil", "The Kardian: a 1.0-litre turbo crossover with a dual-clutch gearbox, built in Brazil.", "1.0L turbocharged I3", "125 hp", "6-speed dual-clutch", 5],
        ["Ford", "Corcel II", "1974", 1974, VI, sS, ICE, "FWD", "#F4F7FA", "Brazil", "The Corcel II: a 1.6-litre front-drive sedan, a Brazilian Ford classic of the 1970s.", "1.6L naturally aspirated I4", "85 hp", "4-speed manual", 5],
        ["Gurgel", "X12", "1973", 1973, VI, sSU, ICE, "RWD", "#1F8A5B", "Brazil", "The Gurgel X12: a Brazilian 4WD off-roader with a 1.6-litre flat-four and a fibreglass body.", "1.6L air-cooled flat-4", "65 hp", "4-speed manual", 4],
        ["Gurgel", "BR-800", "1970", 1970, VI, sS, ICE, "RWD", "#C8102E", "Brazil", "The Gurgel BR-800: Brazil's first all-national car, a 0.8-litre flat-twin city car.", "0.8L air-cooled flat-2", "32 hp", "4-speed manual", 4],
        ["Puma", "GTE", "1972", 1972, VI, sC, ICE, "RWD", "#1E232A", "Brazil", "The Puma GTE: a Brazilian sports coupe with a 1.6-litre flat-four and a fibreglass body.", "1.6L air-cooled flat-4", "65 hp", "4-speed manual", 2],
        ["Troller", "T4", "2024", 2024, SU, sSU, DH, "4WD", "#1F8A5B", "Brazil", "The Troller T4: a 2.0-litre diesel 4WD off-roader built in Ceará, Brazil.", "2.0L turbo diesel I4", "200 hp", "6-speed manual", 4],
        ["IKA", "Torino 380W", "1969", 1969, MU, sM, ICE, "RWD", "#F4F7FA", "Argentina", "The Torino 380W: an Argentine muscle coupe with a 3.8-litre Tornado six and racing pedigree.", "3.8L naturally aspirated I6", "132 hp", "4-speed manual", 4],
        ["Mastretta", "MXT", "2011", 2011, SC, sC, ICE, "RWD", "#C8102E", "Mexico", "The Mastretta MXT: Mexico's first supercar, a 2.3-litre turbo four with 290 hp.", "2.3L turbocharged I4", "290 hp", "5-speed manual", 2],
        ["VUHL", "05", "2024", 2024, SC, sSC, ICE, "RWD", "#1E232A", "Mexico", "The VUHL 05: a Mexican track car with a 2.5-litre turbo five and a carbon monocoque.", "2.5L turbocharged I5", "400 hp", "6-speed sequential", 2]
    ];
})();
