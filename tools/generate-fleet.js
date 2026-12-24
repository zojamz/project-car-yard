'use strict';

const fs = require('fs');
const path = require('path');

const regions = {
  germany: ['Porsche 911 Carrera (992)','Porsche 911 GT3 RS (992)','Porsche Taycan Turbo S','Porsche Cayenne GTS','Porsche Macan GTS','BMW M3 Competition (G80)','BMW M5 (E39)','BMW X5 xDrive40i (G05)','BMW i4 M50','BMW E30 325i','Mercedes-AMG C63','Mercedes-AMG G63','Mercedes-Benz S-Class (W223)','Mercedes-Benz E-Class (W214)','Mercedes-Benz 300 SL Gullwing (1955)','Mercedes-Benz Sprinter 2500','Mercedes-Benz Unimog U4000','Audi RS6 Avant (C8)','Audi R8 V10 Performance','Audi Q7 55 TFSI','Audi quattro (Ur-quattro, 1983)','Audi e-tron GT','Volkswagen Golf GTI (Mk8)','Volkswagen Beetle Type 1 (1967)','Volkswagen ID. Buzz','Opel Manta B GT/E'],
  usa: ['1955 Chevrolet Bel Air','1957 Ford Thunderbird','1959 Cadillac Eldorado Biarritz','1963 Chevrolet Corvette Sting Ray (C2)','1964½ Ford Mustang Coupe','1969 Chevrolet Camaro Z/28','1969 Dodge Charger R/T','1970 Plymouth Barracuda (Hemi Cuda)','1970 Chevrolet Chevelle SS 454','1977 Pontiac Firebird Trans Am','1987 Buick GNX','1996 Dodge Viper GTS','Ford Mustang Dark Horse (S650)','Ford Mustang Shelby GT500','Chevrolet Camaro ZL1','Dodge Challenger SRT Hellcat','Dodge Charger SRT Hellcat Widebody','Chevrolet Corvette Z06 (C8)','Cadillac CT5-V Blackwing','Ford GT (2017)','Dodge Viper ACR (VX)','Tesla Model S Plaid (2021+)','Tesla Model 3 Performance (2018+)','Tesla Model X (2016+)','Tesla Model Y Long Range (2020+)','Tesla Cybertruck (2024+)','Rivian R1T (2022+)','Rivian R1S (2022+)','Lucid Air Sapphire (2023+)','Ford Mustang Mach-E GT (2021+)','Ford F-150 Lightning (2022+)','GMC Hummer EV Pickup (2022+)','Ford F-150 Raptor R','Chevrolet Silverado 1500 ZR2','Jeep Wrangler Rubicon (JL)','Jeep Grand Cherokee Trackhawk'],
  japan: ['Toyota Corolla (E210)','Toyota Camry (XV70)','Toyota Supra (A80)','Toyota GR Yaris','Toyota Prius (XW60)','Toyota Alphard Executive Lounge','Nissan Skyline GT-R (R34)','Nissan GT-R (R35)','Nissan Silvia S15 Spec-R','Nissan Fairlady Z (Z33/350Z)','Honda Civic Type R (FL5)','Honda NSX (NA1)','Honda Fit / Jazz','Mazda RX-7 (FD3S)','Mazda MX-5 Miata (ND)','Subaru Impreza WRX STI','Mitsubishi Lancer Evolution IX','Toyota Land Cruiser 300 Series','Toyota Land Cruiser 79 Series Double Cab','Toyota Hilux GR Sport','Toyota Land Cruiser Prado (J250)','Nissan Patrol Y62','Mitsubishi Pajero Evolution','Suzuki Jimny (JB74)','Isuzu N-Series (NPR) Box Lorry','Isuzu F-Series (FVR) Medium Truck','Isuzu Giga (C-Series) Heavy Tipper','Hino 300 Series Light Lorry','Hino 500 Series Ranger Freight Truck','Hino 700 Series Profia Prime Mover','Mitsubishi Fuso Canter FE','Mitsubishi Fuso Fighter FK/FM','Mitsubishi Fuso Super Great','UD Trucks Quon Heavy Tractor','Toyota Dyna Flatbed Lorry'],
  china: ['BYD Seal','BYD Atto 3 (Yuan Plus)','BYD Han EV','BYD Tang EV','BYD Dolphin','BYD Yangwang U8','BYD Shark PHEV Pickup','NIO ET7','NIO ES8 / EL8','XPeng P7','XPeng G9','Li Auto L9','Li Auto Mega','Zeekr 001','Zeekr 009','Geely Coolray','Geely Monjaro','Lynk & Co 03+','Chery Tiggo 8 Pro','Haval H6','GWM Tank 300','GWM Tank 500','Hongqi H9','GAC Aion Y Plus','Changan UNI-K','Jetour T2 (Traveller)'],
  europe: ['Range Rover Autobiography (L460)','Land Rover Defender 110 (L663)','Aston Martin DB12','Aston Martin Vantage','Bentley Continental GT','Rolls-Royce Phantom VIII','McLaren 750S','Jaguar F-Type R','Mini Cooper S','Lotus Emira','Morgan Plus Six','Ferrari 296 GTB','Ferrari F40','Ferrari Purosangue','Lamborghini Revuelto','Lamborghini Countach LP400','Lamborghini Urus SE','Alfa Romeo Giulia Quadrifoglio','Maserati MC20','Fiat 500 (500e)','Lancia Delta HF Integrale','Pagani Utopia','Bugatti Chiron','Peugeot 208 GT','Peugeot 504 (Classic)','Renault Megane E-Tech','Renault 5 E-Tech','Citroen DS (1967)','Citroen 2CV','Alpine A110 R','Volvo XC90 Recharge','Volvo V60 Cross Country','Volvo 240 Turbo','Polestar 2','Koenigsegg Jesko','Saab 900 Turbo','Skoda Octavia RS','Skoda Superb Combi','Skoda Kodiaq','Cupra Formentor VZ5','SEAT Leon Cupra','Dacia Duster','Dacia Sandero Stepway','Rimac Nevera','Spyker C8 Aileron'],
  'south-korea': ['Hyundai Ioniq 5','Hyundai Ioniq 6','Hyundai Elantra N','Hyundai Sonata','Hyundai Tucson','Hyundai Santa Fe (MX5)','Hyundai Palisade','Hyundai Kona Electric','Hyundai Staria','Hyundai Porter II','Kia EV6 GT','Kia EV9','Kia Telluride','Kia Sorento','Kia Sportage','Kia Stinger GT','Kia Carnival','Kia K5 GT','Kia Seltos','Genesis G70','Genesis G80','Genesis G90','Genesis GV70','Genesis GV80','KG Mobility Rexton'],
  india: ['Tata Nexon EV','Tata Harrier','Tata Safari','Tata Punch','Tata Altroz Racer','Tata Curvv','Tata Tiago','Tata Nano','Tata Prima 5530.S (heavy lorry)','Mahindra Thar','Mahindra Scorpio-N','Mahindra XUV700','Mahindra Bolero','Mahindra XUV 3XO','Mahindra Roxor','Mahindra XEV 9e','Maruti Suzuki Swift','Maruti Suzuki Baleno','Maruti Suzuki Brezza','Maruti Suzuki Ertiga','Maruti Suzuki Grand Vitara','Maruti Suzuki Dzire','Force Gurkha','Hindustan Ambassador','Premier Padmini'],
  australia: ['Holden Commodore VF SS-V Redline','Holden Commodore VL Turbo','Holden Monaro HK GTS 327','Holden Monaro CV8','Holden Torana A9X','Holden Maloo HSV GTSR W1','Holden Statesman Caprice','Holden HQ Kingswood','Holden FJ Special (1953)','Holden Sandman Panel Van','Holden Ute SS','Ford Falcon XY GT-HO Phase III','Ford Falcon XB GT Coupe','Ford Falcon BA/BF XR6 Turbo','Ford Falcon FG X XR8','Ford Falcon FPV GT-F 351','Ford Territory Titanium','Chrysler Valiant Charger R/T E49','Chrysler Valiant Pacer','Leyland P76','HSV Senator Signature','HDT VK SS Group A','Elfin MS8 Streamliner','Bolwell Nagari','Brabham BT62'],
  africa: ['Mobius II (Kenya)','Mobius III (Kenya)','Innoson IVM G5 (Nigeria)','Innoson IVM Fox (Nigeria)','Innoson IVM Caris (Nigeria)','Innoson IVM Granite (Nigeria)','Innoson IVM Ikenga (Nigeria)','Innoson IVM G80 (Nigeria)','Kantanka Omama (Ghana)','Kantanka Onantefo (Ghana)','Kantanka K71 (Ghana)','Kantanka Mensah (Ghana)','Kiira EV (Uganda)','Kiira EVS (Uganda)','Kayoola Coach (Uganda)','Wallys Iris (Tunisia)','Wallys Wolf (Tunisia)','Wallys 619 (Tunisia)','Laraki Epitome (Morocco)','Laraki Fulgura (Morocco)','Paramount Marauder (South Africa)','Birkin S3 Roadster (South Africa)','Perana Z-One (South Africa)','Optimal Energy Joule (South Africa)','Volkswagen Polo Vivo (South Africa)'],
  'south-america': ['Volkswagen SP2 (Brazil)','Volkswagen Gol GTi (Brazil)','Volkswagen Brasilia (Brazil)','Volkswagen Saveiro (Brazil)','Volkswagen Nivus (Brazil)','Volkswagen Kombi Last Edition (Brazil)','Fiat Strada (Brazil)','Fiat Toro (Brazil)','Fiat Pulse Abarth (Brazil)','Fiat Fastback (Brazil)','Fiat Uno Mille (Brazil)','Chevrolet Opala SS (Brazil)','Chevrolet Chevette (Brazil)','Chevrolet Onix RS (Brazil)','Chevrolet Montana (Brazil)','Renault Duster Oroch (Brazil)','Renault Kardian (Brazil)','Ford Corcel II (Brazil)','Gurgel X12 (Brazil)','Gurgel BR-800 (Brazil)','Puma GTE (Brazil)','Troller T4 (Brazil)','IKA Torino 380W (Argentina)','Mastretta MXT (Mexico)','VUHL 05 (Mexico)'],
  eurasia: ['Lada Niva Legend','Lada Niva Travel','Lada 2101 (Zhiguli)','Lada 2105','Lada 2107','Lada Vesta SW Cross','Lada Granta','Lada Largus','UAZ-469 / Hunter','UAZ-452 (Bukhanka)','UAZ Patriot','GAZ-21 Volga','GAZ-24 Volga','GAZelle Next','KamAZ-43118 (6x6 off-road truck)','KamAZ-54901 (prime mover)','Moskvitch 412','Moskvitch 3','Aurus Senat','Aurus Komendant','ZIL-130 (classic lorry)','Ural-4320 (off-road lorry)','ZAZ-965 Zaporozhets','KrAZ-255B (heavy truck)','Marussia B2'],
  'middle-east-sea': ['Proton Saga (Malaysia)','Proton Wira (Malaysia)','Proton Satria Neo R3 (Malaysia)','Proton X50 (Malaysia)','Proton X70 (Malaysia)','Proton S70 (Malaysia)','Perodua Myvi (Malaysia)','Perodua Bezza (Malaysia)','Perodua Ativa (Malaysia)','Perodua Alza (Malaysia)','VinFast VF 3 (Vietnam)','VinFast VF 5 (Vietnam)','VinFast VF 6 (Vietnam)','VinFast VF 7 (Vietnam)','VinFast VF 8 (Vietnam)','VinFast VF 9 (Vietnam)','Togg T10X (Turkey)','Togg T10F (Turkey)','Anadol A1 (Turkey)','W Motors Lykan HyperSport (UAE)','W Motors Fenyr SuperSport (UAE)','Zarooq SandRacer 500GT (UAE)','Iran Khodro Tara (Iran)','Saipa Shahin (Iran)','Pindad Maung (Indonesia)']
};

const regionMeta = {
  germany:{label:'Germany',count:26,country:'Germany'},
  usa:{label:'USA',count:36,country:'United States'},
  japan:{label:'Japan',count:35,country:'Japan'},
  china:{label:'China',count:26,country:'China'},
  europe:{label:'Europe',count:45,country:'Europe'},
  'south-korea':{label:'South Korea',count:25,country:'South Korea'},
  india:{label:'India',count:25,country:'India'},
  australia:{label:'Australia',count:25,country:'Australia'},
  africa:{label:'Africa',count:25,country:'Africa'},
  'south-america':{label:'South & Latin America',count:25,country:'South America'},
  eurasia:{label:'Eurasia',count:25,country:'Eurasia'},
  'middle-east-sea':{label:'Middle East & SEA',count:25,country:'Middle East / SEA'}
};

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}

function splitMakeModel(name) {
  const multi = ['Mercedes-Benz','Mercedes-AMG','Alfa Romeo','Aston Martin','Land Rover','Rolls-Royce','Range Rover','Bayerische?','Volkswagen','Lamborghini','Proton','Perodua','Innoson','Kantanka','Pindad','Mitsubishi','Isuzu','Mahindra','Maruti Suzuki','Holden','Chevrolet','Hindustan','Premier','Morgan','Lotus','Vauxhall','Dacia','Skoda','SEAT','MG','KG Mobility','Force','Hino','UD Trucks','Iran Khodro','W Motors','Zarooq','Li Auto','GAC','GWM','Hongqi','Optimal Energy','Leyland','Chrysler','Plymouth','Pontiac','Cadillac','GMC','Rivian','Lucid','Tesla','Ford','BMW','Audi','Opel','Honda','Nissan','Toyota','Mazda','Subaru','Hyundai','Kia','Genesis','Tata','Maruti','Mitsubishi','Volvo','Polestar','Koenigsegg','Saab','Bugatti','Ferrari','McLaren','Jaguar','Bentley','Mini','Fiat','Lancia','Pagani','Peugeot','Renault','Citroen','Alpine','Cupra','Rimac','Spyker','BYD','NIO','XPeng','Zeekr','Geely','Chery','Haval','VinFast','Togg','Anadol','Laraki','Birkin','Perana','Wallys','Mobius','Innoson','Kantanka','Kiira','Kayoola','Puma','Gurgel','Troller','IKA','Mastretta','VUHL','Lada','UAZ','GAZ','KamAZ','Moskvitch','Aurus','ZIL','Ural','ZAZ','KrAZ','Marussia','Saipa','Pindad','Brabham','Elfin','Bolwell','HSV','HDT'];
  const found = multi.find((prefix) => name.startsWith(prefix + ' '));
  if (found) return [found, name.slice(found.length + 1)];
  const parts = name.split(' ');
  return [parts.shift(), parts.join(' ')];
}

function infer(name, region) {
  const lower = name.toLowerCase();
  const isVintage = /1950|1953|1955|1957|1959|1963|1964|1967|1969|1970|1977|1983|1987|1996|Classic|Classic|Commodore VL|Monaro|Torana|Kingswood|Sandman|Falcon XY|Valiant|Leyland P76|UAZ|Lada 210|Volga|ZIL|Zaporozhets|Moskvitch 412|GAZ-21|GAZ-24|Citroen DS|Citroen 2CV|Peugeot 504|Beetle|Manta|Opel|Ambassador|Padmini|Anadol|Gol GTi|Brasilia|Chevette|Opala|Corcel|Gurgel|Puma GTE|SP2/.test(name);
  const isElectric = /Taycan|i4|iD|e-tron|EV|Electric|Plaid|Cybertruck|Lucid|Mach-E|Lightning|Hummer EV|Kona Electric|Ioniq|Zeekr|NIO|XPeng|Li Auto|Han EV|Tang EV|Dolphin|Seal|Nexon EV|XEV|Rimac|Nevera|Polestar|Joule|Renault 5|Megane|Megane E-Tech|500e|Ni/i.test(name);
  const isLorry = /Lorry|Truck|Tipper|Prime Mover|Freight|Canter|Fighter|Great|Quon|Dyna|Porter|Prima|KamAZ|Ural|ZIL|KrAZ|GAZelle|Unimog|N-Series|F-Series|Giga|700 Series|500 Series|300 Series|3000|Sprinter|Granite/.test(name);
  const isBus = /Coach|Staria|Carnival|Alphard/.test(name);
  let vehicleClass = 'sedan';
  let silhouette = 'sedan';
  if (isLorry) { vehicleClass='lorry_truck'; silhouette=lower.includes('heavy')||lower.includes('giga')||lower.includes('kamaz')||lower.includes('ural')||lower.includes('kraz')?'lorry_heavy':'lorry_cabover'; }
  else if (isBus) { vehicleClass='bus_coach'; silhouette='bus_coach'; }
  else if (isElectric) { vehicleClass='ev'; silhouette=/suv|x[3568]|r1|ix|pro|tang|t2|8|7|9|xev|nivus|kodiaq|tucson|palisade|tiguan|defender|range|urus|purosangue|cayenne|macan|cyber|hummer|wrangler|grand cherokee/.test(lower)?'suv_offroad':'sedan'; }
  else if (/U8|Tank|Thar|Defender|Marauder|Wrangler|Jimny|Niva|Hunter|Patriot|Pindad|Roxor|Gurkha|T4|T2|Ranger|R1T|F-150|Silverado|Hummer|Montero|Pajero|Land Cruiser|Prado|Patrol|Hilux|Pick|Pickup|Raptor|Xterra|Urus|Purosangue|Territory|Tucson|Santa Fe|Palisade|GV80|GV70|Rexton|Harrier|XUV|Safari|Scorpio|Brezza|Grand Vitara|Tiguan|X3|X5|Q7|Cayenne|Macan|Kodiaq|Duster|Sandero|XPeng G9|G9|Li|SUV|4x4/.test(name)) { vehicleClass='suv_offroad'; silhouette=lower.includes('pickup')||lower.includes('r1t')||lower.includes('f-150')||lower.includes('silverado')||lower.includes('hilux')||lower.includes('shark')||lower.includes('ute')||lower.includes('maloo')||lower.includes('roxor')?'pickup':'suv_offroad'; }
  else if (/GT3|911|911|Supra|GT-R|Skyline|NSX|RX-7|MX-5|Corvette|Viper|Hellcat|Charger|Camaro|Mustang|GT500|Dark Horse|Z06|Vantage|DB12|McLaren|Ferrari|Lamborghini|Countach|Revuelto|Aston|Porsche|Alpine|C8|S3|Nagari|BT62|Streamliner|Koenigsegg|Jesko|Bugatti|Chiron|Pagani|Utopia|Rimac|Lykan|Fenyr|Zarooq|Morgan|Lotus|Jagumo|Spyker|Maserati|MC20|F40|E39|Elfin/.test(name)) { vehicleClass= /Viper|Hellcat|Charger|Camaro|Mustang|GT500|Dark Horse|Chevelle|Cuda|Barracuda|Firebird|GNX/.test(name)?'muscle':'supercar'; silhouette='supercar'; }
  else if (/Golf|Civic|Fit|Jazz|Yaris|Swift|Baleno|Nano|Tiago|Altroz|Punch|Dolphin|208|5 E-Tech|Mini|Polo|Swift|Spark|K5|Sportage|Seltos|Leon|Sandero|Bezza|Myvi|Ativa|Alza|Saga|S70|Tara|Shahin|Uno|Br-800|X12|Chevette|Nivus|Saveiro|Kia/.test(name)) { vehicleClass='hatch'; silhouette='sedan'; }
  else if (isVintage) { vehicleClass='vintage'; silhouette='vintage_classic'; }
  else if (/Phantom|S-Class|Bentley|Rolls|G90|Senat|Komendant|Hongqi/.test(name)) { vehicleClass='luxury'; silhouette='luxury'; }
  const powertrain = isElectric ? 'EV' : /Prius|Hybrid|Ioniq|Brezza|RAV4|Nexon EV/.test(name) ? 'Hybrid' : isLorry ? 'Diesel Heavy' : 'ICE';
  const era = isVintage ? '1950-1999' : /202|201[5-9]|201[0-4]/.test(name) ? '2015-2026' : '2000-2014';
  const scenes = vehicleClass==='suv_offroad'||vehicleClass==='pickup'
    ? ['offroad','countryside','desert_dunes','mountain_pass','suburban','city']
    : vehicleClass==='lorry_truck'
      ? ['highway','industrial_yard','countryside','city','wet_rain']
      : vehicleClass==='bus_coach'
        ? ['city','suburban','highway','countryside']
        : ['supercar','muscle','sports'].includes(vehicleClass)
          ? ['city','mountain_pass','coastal','track','highway','wet_rain']
          : vehicleClass==='vintage'
            ? ['countryside','coastal','suburban','city','mountain_pass']
            : ['city','suburban','countryside','highway','coastal','wet_rain'];
  const [make, model] = splitMakeModel(name);
  return { make, model, vehicleClass, silhouette, powertrain, era, scenes, isVintage, isElectric, isCommercial:isLorry||isBus };
}

const outDir = path.join(__dirname,'..','src','data','cars');
fs.mkdirSync(outDir,{recursive:true});
let total=0;
for (const [region,names] of Object.entries(regions)) {
  const meta=regionMeta[region];
  if (names.length!==meta.count) throw new Error(`${region}: ${names.length} != ${meta.count}`);
  const records=names.map((name,index)=>{
    const info=infer(name,region);
    const record={
      id:`${slug(region).slice(0,12).toUpperCase()}-${String(index+1).padStart(3,'0')}`,
      slug:slug(name),
      make:info.make,
      model:info.model,
      yearLabel:name.match(/19\d{2}|20\d{2}/)?name.match(/19\d{2}|20\d{2}/)[0]:'',
      era:info.era,
      region,
      country:meta.country,
      vehicleClass:info.vehicleClass,
      silhouette:info.silhouette,
      powertrain:info.powertrain,
      drivetrain:info.vehicleClass==='suv_offroad'||/AWD|4WD|Quattro|xDrive/.test(name)?'AWD/4WD':'FWD/RWD',
      factoryColorHex:['#C7CDD4','#1E232A','#BFC5CA','#8C1728','#E6E8EA','#23354D','#6E7D62'][index%7],
      accentTrimHex:'#00C8F0',
      isVintage:info.isVintage,
      isElectric:info.isElectric,
      isCommercial:info.isCommercial,
      scenes:info.scenes,
      summary:`${name} regional catalogue entry for verified sourcing and model-matched parts.`,
      specs:{make:info.make,model:info.model,origin:meta.country,powertrain:info.powertrain,drivetrain:info.vehicleClass==='suv_offroad'?'AWD/4WD':'FWD/RWD'},
      compatiblePartTags:[info.powertrain==='EV'?'ev':'passenger',info.vehicleClass],
      additionalTags:[info.vehicleClass],
      mediaBasePath:`/public/media/cars/${region}/${slug(name)}`
    };
    return record;
  });
  total+=records.length;
  fs.writeFileSync(path.join(outDir,`${region}.js`),`(function(global){'use strict';global.NyumbaFleetRegions=global.NyumbaFleetRegions||{};global.NyumbaFleetRegions[${JSON.stringify(region)}]=${JSON.stringify(records,null,2)};})(window);\n`);
  fs.writeFileSync(path.join(outDir,`${region}.ts`),`import type { FleetVehicle } from './types';\n\nexport const ${region.replace(/-/g,'_')}: FleetVehicle[] = ${JSON.stringify(records,null,2)};\n`);
  fs.writeFileSync(path.join(outDir,`${region}.d.ts`),`import type { FleetVehicle } from '../types';\nexport const ${region.replace(/-/g,'_')}: FleetVehicle[];\n`);
}

const types=`export interface FleetVehicle {\n  id:string;slug:string;make:string;model:string;yearLabel:string;era:string;region:string;country:string;vehicleClass:string;silhouette:string;powertrain:string;drivetrain:string;factoryColorHex:string;accentTrimHex:string;isVintage:boolean;isElectric:boolean;isCommercial:boolean;scenes:string[];summary:string;specs:Record<string,string>;compatiblePartTags:string[];additionalTags:string[];mediaBasePath:string;\n}\n`;
fs.writeFileSync(path.join(outDir,'types.d.ts'),types);
fs.writeFileSync(path.join(outDir,'types.ts'),types);

fs.writeFileSync(path.join(outDir,'index.js'),`(function(global){'use strict';global.NyumbaFleet=global.NyumbaFleet||{};global.NyumbaFleet.regions=${JSON.stringify(Object.fromEntries(Object.entries(regions).map(([r,n])=>[r,regionMeta[r].label])))};global.NyumbaFleet.all=[];${Object.keys(regions).map(r=>`global.NyumbaFleet.all=global.NyumbaFleet.all.concat(global.NyumbaFleetRegions[${JSON.stringify(r)}]||[]);`).join('\n')}})(window);\n`);
const tsImports=Object.keys(regions).map(r=>`import { ${r.replace(/-/g,'_')} as ${r.replace(/-/g,'_')}Fleet } from './${r}';`).join('\n');
const tsIndex=`${tsImports}\nimport type { FleetVehicle } from './types';\n\nexport const regionalFleets = {${Object.keys(regions).map(r=>`\n  '${r}': ${r.replace(/-/g,'_')}Fleet`).join(',')}\n};\n\nexport const allVehicles: FleetVehicle[] = [${Object.keys(regions).map(r=>`\n  ...${r.replace(/-/g,'_')}Fleet`).join(',')}\n];\n`;
fs.writeFileSync(path.join(outDir,'index.ts'),tsIndex);

console.log(`Generated ${total} vehicles across ${Object.keys(regions).length} regional files.`);
