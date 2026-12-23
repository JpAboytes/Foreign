// Códigos cortos para dibujar rutas (SON ··· MXL). Los estados usan su abreviatura
// y las ciudades su código de aeropuerto. Lo que no esté aquí se escribe completo.
const CODES: Record<string, string> = {
  Aguascalientes: 'AGS', 'Baja California': 'BC', 'Baja California Sur': 'BCS', Campeche: 'CAM', Chiapas: 'CHIS',
  Chihuahua: 'CHIH', 'Ciudad de México': 'CDMX', Coahuila: 'COAH', Colima: 'COL', Durango: 'DGO',
  'Estado de México': 'MEX', Guanajuato: 'GTO', Guerrero: 'GRO', Hidalgo: 'HGO', Jalisco: 'JAL', Michoacán: 'MICH',
  Morelos: 'MOR', Nayarit: 'NAY', 'Nuevo León': 'NL', Oaxaca: 'OAX', Puebla: 'PUE', Querétaro: 'QRO',
  'Quintana Roo': 'QROO', 'San Luis Potosí': 'SLP', Sinaloa: 'SIN', Sonora: 'SON', Tabasco: 'TAB', Tamaulipas: 'TAMPS',
  Tlaxcala: 'TLAX', Veracruz: 'VER', Yucatán: 'YUC', Zacatecas: 'ZAC',
  Mexicali: 'MXL', Tijuana: 'TIJ', Ensenada: 'ESE', Hermosillo: 'HMO', 'Ciudad Obregón': 'CEN', Guaymas: 'GYM',
  Culiacán: 'CUL', Mazatlán: 'MZT', 'Los Mochis': 'LMM', 'La Paz': 'LAP', Monterrey: 'MTY', Guadalajara: 'GDL',
  Torreón: 'TRC', 'Ciudad Juárez': 'CJS',
};

/** Nombre sin acentos ni mayúsculas, para comparar lugares escritos a mano. */
export const normalizePlace = (name: string): string =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

const BY_NAME = new Map(Object.entries(CODES).map(([name, code]) => [normalizePlace(name), code]));

/** Código de un estado o ciudad, sin importar acentos ni mayúsculas; `null` si no está en la lista. */
export const placeCode = (name: string): string | null => BY_NAME.get(normalizePlace(name)) ?? null;
