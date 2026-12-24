(function (global) {
    'use strict';

    function slug(value) {
        return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }

    function makeSpareParts(vehicle) {
        const ev = vehicle.isElectric || vehicle.powertrain === 'EV';
        const commercial = vehicle.isCommercial || vehicle.vehicleClass === 'lorry_truck';
        const tags = commercial
            ? ['Air-brake chamber','Relay valve','Heavy-duty injector','Turbocharger','Leaf spring','Kingpin kit','PTO seal','Fuel-water separator','Heavy drum shoe']
            : ev
                ? ['Regenerative brake pads','Cabin HEPA filter','HV battery coolant valve','12V auxiliary battery','Inverter relay','Charge-port actuator','Aero undertray']
                : vehicle.isVintage
                    ? ['Carburetor rebuild kit','Distributor cap','Points set','Drum brake wheel cylinder','Radiator core','Mechanical fuel pump','Rubber weatherstrip']
                    : ['Oil filter','Air filter','Cabin filter','Brake pads','Slotted rotors','Shock absorber','Spark plugs','Cooling radiator','Water pump','Timing kit','Alternator','Starter','Headlamp'];
        return tags.map((tag, index) => ({
            id: `PART-${slug(vehicle.make)}-${slug(vehicle.model)}-${String(index + 1).padStart(2, '0')}`,
            name: `${tag} - ${vehicle.make} ${vehicle.model}`,
            category: commercial ? 'Commercial' : ev ? 'EV Service' : 'Spare Parts',
            oem: `${slug(vehicle.make).slice(0, 3).toUpperCase()}-${slug(vehicle.model).slice(0, 8).toUpperCase()}-${String(index + 101)}`,
            compatible: [`${vehicle.make} ${vehicle.model}`],
            region: vehicle.region,
            vehicleClass: vehicle.vehicleClass,
            powertrain: vehicle.powertrain,
            estimatedPrice: commercial ? 42000 + index * 9500 : ev ? 28000 + index * 6400 : 4800 + index * 2400,
            source: 'Catalog estimate'
        }));
    }

    function makeAdditionals(vehicle) {
        const kit = vehicle.vehicleClass === 'lorry_truck' || vehicle.isCommercial
            ? ['Fifth-wheel coupling','Hydraulic PTO kit','Cargo-bed tarpaulin','Auxiliary diesel tank','Fleet telematics','Rear-view camera','Heavy mud flaps']
            : vehicle.vehicleClass === 'suv_offroad' || vehicle.vehicleClass === 'pickup'
                ? ['Snorkel','Steel bull bar','Recovery winch','Suspension lift kit','Differential locker','Roof rack','Skid plate','LED trail light bar','All-terrain tyre package']
                : vehicle.isElectric
                    ? ['Level-2 wallbox charger','CCS2/Type-2/NACS adapter','V2L discharge cable','Cargo organizer','Thermal care kit','Aero wheel cover']
                    : vehicle.isVintage
                        ? ['Period steering wheel','Classic-look Bluetooth radio','Electronic ignition conversion','Stainless restoration bolt set','Satin indoor cover']
                        : ['supercar','muscle','sports'].includes(vehicle.vehicleClass)
                            ? ['Cold-air intake','Cat-back exhaust','Carbon front splitter','Forged wheel set','Big-brake kit','Short-throw shifter','Track harness']
                            : ['All-weather mats','Ceramic tint kit','Roof cargo box','Wireless CarPlay head unit','Tow bar','Protective car cover'];
        return kit.map((tag, index) => ({
            id: `ADD-${slug(vehicle.make)}-${slug(vehicle.model)}-${String(index + 1).padStart(2, '0')}`,
            name: `${tag} - ${vehicle.make} ${vehicle.model}`,
            category: 'Additionals & Upgrades',
            sku: `${slug(vehicle.make).toUpperCase()}-${slug(vehicle.model).toUpperCase()}-${String(index + 301)}`,
            compatible: [`${vehicle.make} ${vehicle.model}`],
            region: vehicle.region,
            vehicleClass: vehicle.vehicleClass,
            estimatedPrice: 18000 + index * 7250,
            source: 'Catalog estimate'
        }));
    }

    function matchSpareParts(vehicle) {
        return makeSpareParts(vehicle);
    }

    function matchAdditionals(vehicle) {
        return makeAdditionals(vehicle);
    }

    global.NyumbaFitment = {
        slug,
        matchSpareParts,
        matchAdditionals
    };
})(window);
