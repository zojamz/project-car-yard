import { germany as germanyFleet } from './germany';
import { usa as usaFleet } from './usa';
import { japan as japanFleet } from './japan';
import { china as chinaFleet } from './china';
import { europe as europeFleet } from './europe';
import { south_korea as south_koreaFleet } from './south-korea';
import { india as indiaFleet } from './india';
import { australia as australiaFleet } from './australia';
import { africa as africaFleet } from './africa';
import { south_america as south_americaFleet } from './south-america';
import { eurasia as eurasiaFleet } from './eurasia';
import { middle_east_sea as middle_east_seaFleet } from './middle-east-sea';
import type { FleetVehicle } from './types';

export const regionalFleets = {
  'germany': germanyFleet,
  'usa': usaFleet,
  'japan': japanFleet,
  'china': chinaFleet,
  'europe': europeFleet,
  'south-korea': south_koreaFleet,
  'india': indiaFleet,
  'australia': australiaFleet,
  'africa': africaFleet,
  'south-america': south_americaFleet,
  'eurasia': eurasiaFleet,
  'middle-east-sea': middle_east_seaFleet
};

export const allVehicles: FleetVehicle[] = [
  ...germanyFleet,
  ...usaFleet,
  ...japanFleet,
  ...chinaFleet,
  ...europeFleet,
  ...south_koreaFleet,
  ...indiaFleet,
  ...australiaFleet,
  ...africaFleet,
  ...south_americaFleet,
  ...eurasiaFleet,
  ...middle_east_seaFleet
];
