import { normalizePlace } from './placeCodes';

const STATE_BY_CITY: Record<string, string> = {
  Mexicali: 'Baja California', Tijuana: 'Baja California', Ensenada: 'Baja California', Tecate: 'Baja California',
  Rosarito: 'Baja California', Hermosillo: 'Sonora', 'Ciudad Obregón': 'Sonora', Obregón: 'Sonora', Guaymas: 'Sonora',
  Navojoa: 'Sonora', Nogales: 'Sonora', 'Puerto Peñasco': 'Sonora', Caborca: 'Sonora', Culiacán: 'Sinaloa',
  Mazatlán: 'Sinaloa', 'Los Mochis': 'Sinaloa', 'La Paz': 'Baja California Sur', 'Los Cabos': 'Baja California Sur',
  Monterrey: 'Nuevo León', Guadalajara: 'Jalisco', Torreón: 'Coahuila', 'Ciudad Juárez': 'Chihuahua',
};

// Los estados que no están aquí usan la hora del centro.
const TIME_ZONE_BY_STATE: Record<string, string> = {
  'Baja California': 'America/Tijuana',
  Sonora: 'America/Hermosillo',
  'Baja California Sur': 'America/Mazatlan',
  Sinaloa: 'America/Mazatlan',
  Nayarit: 'America/Mazatlan',
  'Quintana Roo': 'America/Cancun',
};
const CENTRAL = 'America/Mexico_City';
const CENTRAL_STATES = [
  'Aguascalientes', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México', 'CDMX', 'Coahuila', 'Colima', 'Durango',
  'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nuevo León', 'Oaxaca',
  'Puebla', 'Querétaro', 'San Luis Potosí', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
];
// Ciudad Juárez va con Estados Unidos y no con su estado. America/Denver tiene la misma hora y existe en
// teléfonos viejos, que no conocen America/Ciudad_Juarez.
const TIME_ZONE_BY_CITY: Record<string, string> = { 'Ciudad Juárez': 'America/Denver' };

const byName = <T>(entries: Record<string, T>): Map<string, T> =>
  new Map(Object.entries(entries).map(([name, value]) => [normalizePlace(name), value]));

const states = byName(STATE_BY_CITY);
const cityZones = byName(TIME_ZONE_BY_CITY);
const stateZones = byName({
  ...Object.fromEntries(CENTRAL_STATES.map((state) => [state, CENTRAL])),
  ...TIME_ZONE_BY_STATE,
});

/** «Hermosillo, Sonora» → ['hermosillo', 'sonora']. */
const parts = (place: string): string[] => place.split(',').map(normalizePlace).filter(Boolean);

/** Zona horaria de una ciudad o estado, o `null` si no la conocemos. */
export const placeTimeZone = (place: string): string | null => {
  for (const part of parts(place)) {
    const zone = cityZones.get(part) ?? stateZones.get(normalizePlace(states.get(part) ?? part));
    if (zone) return zone;
  }
  return null;
};

/** ¿El destino es la ciudad de la que viene la persona, o está en su estado? */
export const isHometown = (destination: string, home: string | undefined): boolean => {
  if (!home) return false;
  const homeParts = parts(home);
  return parts(destination).some(
    (part) => homeParts.includes(part) || homeParts.includes(normalizePlace(states.get(part) ?? part)),
  );
};
