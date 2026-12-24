export interface FleetVehicle {
  id:string;slug:string;make:string;model:string;yearLabel:string;era:string;region:string;country:string;vehicleClass:string;silhouette:string;powertrain:string;drivetrain:string;factoryColorHex:string;accentTrimHex:string;isVintage:boolean;isElectric:boolean;isCommercial:boolean;scenes:string[];summary:string;specs:Record<string,string>;compatiblePartTags:string[];additionalTags:string[];mediaBasePath:string;
}
