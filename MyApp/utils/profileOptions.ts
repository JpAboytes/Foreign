// Opciones de perfil que se muestran en registro, editar perfil y «Completa tu perfil».

// Se guardan en minúsculas (así están los perfiles existentes); la interfaz las muestra con mayúscula.
export const INTERESTS = ['deportes', 'gimnasio', 'programación', 'música', 'arte', 'viajes'];

// Debe coincidir con private.is_origin_state (migración 20261223000028).
export const FOREIGN_ORIGIN = 'Extranjero';
export const ORIGIN_STATES = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua',
  'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero',
  'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla',
  'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas',
  'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', FOREIGN_ORIGIN,
];

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Minúsculas y sin acentos, para buscar. */
export const normalizeText = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Intereses como se guardan: «Deportes» y «deportes» son el mismo, y la base los compara tal cual
 * para sugerir gente. Conserva los que no están en la lista.
 */
export const canonicalInterests = (interests: string[]): string[] => [
  ...new Set(
    interests.map(
      (interest) => INTERESTS.find((item) => normalizeText(item) === normalizeText(interest)) ?? interest
    )
  ),
];

/** ¿Aparecen todas las palabras de `query` en `text`? Una búsqueda vacía coincide con todo. */
export const matchesSearch = (text: string, query: string): boolean => {
  const haystack = normalizeText(text);
  return normalizeText(query).split(/\s+/).every((word) => haystack.includes(word));
};

/** Ciudad y estado de origen en una línea, sin repetirlos: «Hermosillo, Sonora». */
export const formatOrigin = ({ origin, originState }: { origin?: string; originState?: string }): string =>
  origin && originState && normalizeText(origin) !== normalizeText(originState)
    ? `${origin}, ${originState}`
    : originState || origin || '';
