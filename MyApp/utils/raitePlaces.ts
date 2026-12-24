import { normalizeText } from './profileOptions';

const STATE_BY_CITY: Record<string, string> = {
  Mexicali: 'Baja California', Tijuana: 'Baja California', Ensenada: 'Baja California', Tecate: 'Baja California',
  Rosarito: 'Baja California', Hermosillo: 'Sonora', 'Ciudad Obregón': 'Sonora', Obregón: 'Sonora', Guaymas: 'Sonora',
  Navojoa: 'Sonora', Nogales: 'Sonora', 'Puerto Peñasco': 'Sonora', Caborca: 'Sonora', Culiacán: 'Sinaloa',
  Mazatlán: 'Sinaloa', 'Los Mochis': 'Sinaloa', 'La Paz': 'Baja California Sur', 'Los Cabos': 'Baja California Sur',
  Monterrey: 'Nuevo León', Guadalajara: 'Jalisco', Torreón: 'Coahuila', 'Ciudad Juárez': 'Chihuahua',
  'San Felipe': 'Baja California', 'San Quintín': 'Baja California', 'Agua Prieta': 'Sonora',
  'San José del Cabo': 'Baja California Sur', 'Cabo San Lucas': 'Baja California Sur', Tepic: 'Nayarit',
  Cancún: 'Quintana Roo', 'Playa del Carmen': 'Quintana Roo', Chetumal: 'Quintana Roo', Tulum: 'Quintana Roo',
  Saltillo: 'Coahuila', León: 'Guanajuato', Toluca: 'Estado de México', Morelia: 'Michoacán', Mérida: 'Yucatán',
  Reynosa: 'Tamaulipas', Matamoros: 'Tamaulipas', 'Nuevo Laredo': 'Tamaulipas', Tampico: 'Tamaulipas',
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
// Estas fronteras van con Estados Unidos y no con su estado. America/Denver tiene la misma hora y existe en
// teléfonos viejos, que no conocen America/Ciudad_Juarez.
const TIME_ZONE_BY_CITY: Record<string, string> = {
  'Ciudad Juárez': 'America/Denver', Reynosa: 'America/Matamoros', Matamoros: 'America/Matamoros',
  'Nuevo Laredo': 'America/Matamoros',
};

const byName = <T>(entries: Record<string, T>): Map<string, T> =>
  new Map(Object.entries(entries).map(([name, value]) => [normalizeText(name), value]));

const states = byName(STATE_BY_CITY);
const cityZones = byName(TIME_ZONE_BY_CITY);
const stateZones = byName({
  ...Object.fromEntries(CENTRAL_STATES.map((state) => [state, CENTRAL])),
  ...TIME_ZONE_BY_STATE,
});

/** «Cd. Obregón, Sonora» → ['ciudad obregon', 'sonora']. */
const parts = (place: string): string[] =>
  place
    .split(',')
    .map((part) => normalizeText(part).replace(/^cd\.?\s+/, 'ciudad '))
    .filter(Boolean);

const zoneOf = (name: string): string | undefined =>
  cityZones.get(name) ?? stateZones.get(normalizeText(states.get(name) ?? name));

/** Zona horaria de una ciudad o estado, o `null` si no la conocemos. */
export const placeTimeZone = (place: string): string | null => {
  const all = parts(place);
  for (const part of all) {
    const zone = zoneOf(part);
    if (zone) return zone;
  }
  // «Mexicali centro», «Guadalupe Zacatecas»: manda el estado del final y luego la ciudad del principio.
  for (const part of all) {
    const words = part.split(' ');
    const cuts = words.map((_, i) => i).slice(1);
    const state = cuts.map((i) => stateZones.get(words.slice(i).join(' '))).find(Boolean);
    const zone = state ?? cuts.reverse().map((i) => zoneOf(words.slice(0, i).join(' '))).find(Boolean);
    if (zone) return zone;
  }
  return null;
};

/** ¿El destino es la ciudad de la que viene la persona, o está en su estado? */
export const isHometown = (destination: string, home: string | undefined): boolean => {
  if (!home) return false;
  const homeParts = parts(home);
  return parts(destination).some(
    (part) => homeParts.includes(part) || homeParts.includes(normalizeText(states.get(part) ?? part)),
  );
};
