import { normalizeText } from './profileOptions';

const STATE_BY_CITY: Record<string, string> = {
  Mexicali: 'Baja California', Tijuana: 'Baja California', Ensenada: 'Baja California', Tecate: 'Baja California',
  Rosarito: 'Baja California', Hermosillo: 'Sonora', 'Ciudad Obregón': 'Sonora', Obregón: 'Sonora', Guaymas: 'Sonora',
  Navojoa: 'Sonora', Nogales: 'Sonora', 'Puerto Peñasco': 'Sonora', Caborca: 'Sonora', Culiacán: 'Sinaloa',
  Mazatlán: 'Sinaloa', 'Los Mochis': 'Sinaloa', 'La Paz': 'Baja California Sur', 'Los Cabos': 'Baja California Sur',
  Monterrey: 'Nuevo León', Guadalajara: 'Jalisco', Torreón: 'Coahuila', 'Ciudad Juárez': 'Chihuahua',
  'San Felipe': 'Baja California', 'Guerrero Negro': 'Baja California Sur', 'San Quintín': 'Baja California', 'Agua Prieta': 'Sonora',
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

// Como se suelen abreviar después de la coma, sin puntos.
const STATE_ALIASES: Record<string, string> = {
  bc: 'baja california', bcs: 'baja california sur', son: 'sonora', sin: 'sinaloa', nay: 'nayarit', qroo: 'quintana roo',
  'q roo': 'quintana roo', chih: 'chihuahua', gto: 'guanajuato', jal: 'jalisco', nl: 'nuevo leon', slp: 'san luis potosi',
  ver: 'veracruz', edomex: 'estado de mexico',
};

const byName = <T>(entries: Record<string, T>): Map<string, T> =>
  new Map(Object.entries(entries).map(([name, value]) => [normalizeText(name), value]));

const states = byName(STATE_BY_CITY);
const cityZones = byName(TIME_ZONE_BY_CITY);
const stateZones = byName({
  ...Object.fromEntries(CENTRAL_STATES.map((state) => [state, CENTRAL])),
  ...TIME_ZONE_BY_STATE,
});

// Solo o con su estado es Ciudad Juárez; en «Juárez, Mexicali» es una colonia o una calle.
const JUAREZ = /^\s*ju[aá]rez\s*(,?\s*chih(uahua|\.)?\s*)?$/i;

/** «Cd. Obregón, Sonora» → ['ciudad obregon', 'sonora']. */
const parts = (place: string): string[] =>
  (JUAREZ.test(place.normalize('NFC')) ? 'Ciudad Juárez, Chihuahua' : place)
    .split(',')
    .map((part) => normalizeText(part).replace(/^cd\.?\s+/, 'ciudad '))
    .filter(Boolean);

const zoneOf = (name: string): string | undefined =>
  cityZones.get(name) ?? stateZones.get(normalizeText(states.get(name) ?? name));

/** Zona de una ciudad cuando también se escribió su estado: «Nogales, Veracruz» no es la de Sonora. */
const zoneInState = (city: string | undefined, state: string): string | undefined =>
  (city && normalizeText(states.get(city) ?? '') === state && cityZones.get(city)) || stateZones.get(state);

/** La ciudad o el estado con que empieza el texto: «mexicali colonia hidalgo» → «mexicali». */
const leadingPlace = (words: string[]): string | undefined => {
  for (let i = words.length; i > 0; i -= 1) {
    const name = words.slice(0, i).join(' ');
    if (zoneOf(name)) return name;
  }
  return undefined;
};

/** El estado con que termina: «guadalupe zacatecas» → «zacatecas». */
const trailingState = (words: string[]): string | undefined => {
  for (let i = 1; i < words.length; i += 1) {
    const name = words.slice(i).join(' ');
    if (stateZones.has(name)) return name;
  }
  return undefined;
};

/** Zona horaria de una ciudad o estado, o `null` si no la conocemos. */
export const placeTimeZone = (place: string): string | null => {
  const [first, ...rest] = parts(place).map((part) => STATE_ALIASES[part.replace(/\./g, '')] ?? part);
  if (!first) return null;
  const words = first.split(/\s+/);
  const city = leadingPlace(words);

  const written = rest.find((part) => stateZones.has(part));
  if (written) return zoneInState(city, written) ?? null;

  // El estado del final solo cuenta si va justo después de la ciudad: en «Mexicali colonia Hidalgo» es una calle.
  const state = trailingState(words);
  if (state && city !== first && (!city || `${city} ${state}` === words.join(' '))) {
    return zoneInState(city, state) ?? null;
  }
  if (city) return zoneOf(city) ?? null;
  return rest.map(zoneOf).find(Boolean) ?? null;
};

/** ¿El destino es la ciudad de la que viene la persona, o está en su estado? */
export const isHometown = (destination: string, home: string | undefined): boolean => {
  if (!home) return false;
  const homeParts = parts(home);
  return parts(destination).some(
    (part) => homeParts.includes(part) || homeParts.includes(normalizeText(states.get(part) ?? part)),
  );
};
