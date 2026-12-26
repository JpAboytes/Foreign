import { ORIGIN_STATES, FOREIGN_ORIGIN, normalizeText } from './profileOptions';

export interface UniversityRequest {
  id: string;
  name: string;
  campus: string;
  city: string;
  state: string;
  /** null si pidió sin correo institucional. */
  domain: string | null;
  createdAt: string;
  /** Quien ya eligió un campus lo conserva al activar o unir. */
  hasCampus: boolean;
}

export interface RequestedCampus {
  key: string;
  campus: string;
  city: string;
  state: string;
  requests: UniversityRequest[];
}

/** Solicitudes que se resuelven juntas: todas las de un dominio, o una sola si no trae correo. */
export interface RequestGroup {
  /** Cualquiera de sus solicitudes sirve para resolver el grupo completo. */
  id: string;
  domain: string | null;
  requests: UniversityRequest[];
  since: string;
  /** Cómo escribieron la universidad y el campus, de lo más pedido a lo menos. */
  names: { label: string; count: number }[];
  /** Nombre más repetido. */
  name: string;
  campuses: RequestedCampus[];
}

/** Un campus de `approve_university_request`. Los que ya existen solo llevan el nombre. */
export interface CampusChoice {
  campus: string;
  city?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  request_ids: string[];
}

export const CAMPUS_STATES = ORIGIN_STATES.filter((state) => state !== FOREIGN_ORIGIN);

/** Igual que private.university_key (migración 20261225000044): «U.P.» y «up» son iguales. */
export const universityKey = (text: string): string => normalizeText(text).replace(/[^a-z0-9]/g, '');

/** Agrupa por clave, de la más repetida a la menos; los empates quedan en el orden en que llegaron. */
const groupBy = <T>(items: T[], keyOf: (item: T) => string): T[][] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
};

const mostCommon = <T>(items: T[], keyOf: (item: T) => string): T => groupBy(items, keyOf)[0]![0]!;

const toGroup = (requests: UniversityRequest[]): RequestGroup => {
  const sorted = [...requests].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const first = sorted[0]!;
  return {
    id: first.id,
    domain: first.domain,
    requests: sorted,
    since: first.createdAt,
    names: groupBy(sorted, (r) => `${universityKey(r.name)}|${universityKey(r.campus)}`).map((same) => ({
      label: `${same[0]!.name}, ${same[0]!.campus}`,
      count: same.length,
    })),
    name: mostCommon(sorted, (r) => universityKey(r.name)).name,
    campuses: groupBy(sorted, (r) => universityKey(r.campus)).map((same) => {
      const place = mostCommon(same, (r) => `${universityKey(r.city)}|${r.state}`);
      return {
        key: universityKey(place.campus),
        campus: same[0]!.campus,
        city: place.city,
        state: place.state,
        requests: same,
      };
    }),
  };
};

/** De la que lleva más tiempo esperando a la más nueva. */
export const groupRequests = (requests: UniversityRequest[]): RequestGroup[] =>
  groupBy(requests, (r) => r.domain ?? r.id)
    .map(toGroup)
    .sort((a, b) => Date.parse(a.since) - Date.parse(b.since));

const HOUR = 60 * 60 * 1000;
/** La meta del spec es resolver en 48 horas. */
export const LATE_HOURS = 48;

export const waitingTime = (since: string, now = Date.now()): { label: string; late: boolean } => {
  const hours = Math.floor((now - Date.parse(since)) / HOUR);
  const days = Math.floor(hours / 24);
  const label =
    hours < 1 ? 'Hace un momento' : hours < 24 ? `Hace ${hours} h` : `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
  return { label, late: hours >= LATE_HOURS };
};

export const people = (count: number): string => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** «31.8650, -116.6210», como se copia de Google Maps. null si no son coordenadas. */
export const parseCoordinates = (text: string): { latitude: number; longitude: number } | null => {
  const match = text.trim().match(/^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
};

export const mapsSearchUrl = (...parts: string[]): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.filter(Boolean).join(', '))}`;

/** «@IPN.mx» o «https://www.ipn.mx/» → «ipn.mx». null si no es un dominio. */
export const cleanDomain = (text: string): string | null => {
  const domain = text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^.*@/, '')
    .replace(/^www\./, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) ? domain : null;
};

/** Dos campus pedidos pueden terminar en el mismo: se manda uno con las solicitudes de ambos. */
export const mergeCampusChoices = (choices: CampusChoice[]): CampusChoice[] =>
  groupBy(choices, (choice) => universityKey(choice.campus)).map((same) => ({
    ...same[0]!,
    request_ids: same.flatMap((choice) => choice.request_ids),
  }));

/**
 * Cuántas personas se quedan sin campus. El servidor asigna el que las incluya en `request_ids` y, si ninguno, el que
 * se llame como el que pidieron, entre los de la universidad y los que se crean.
 */
export const countWithoutCampus = (group: RequestGroup, choices: CampusChoice[], existing: string[] = []): number => {
  const assigned = new Set(choices.flatMap((choice) => choice.request_ids));
  const names = new Set([...existing, ...choices.map((choice) => choice.campus)].map(universityKey));
  return group.requests.filter((r) => !r.hasCampus && !assigned.has(r.id) && !names.has(universityKey(r.campus))).length;
};

/** Texto del aviso que se confirma al activar o unir. */
export const withoutCampusWarning = (count: number): string => {
  if (count === 0) return '';
  return count === 1
    ? ' 1 persona se quedará sin campus y tendrá que elegirlo.'
    : ` ${count} personas se quedarán sin campus y tendrán que elegirlo.`;
};

/** Qué pasa con quienes la pidieron, para el aviso de confirmar. */
export const outcomeText = (group: RequestGroup): string => {
  const count = group.requests.length;
  if (!group.domain) return 'Quien la pidió recibirá su aviso, pero no quedará verificado su correo.';
  return count === 1
    ? '1 persona quedará verificada y recibirá su aviso.'
    : `${count} personas quedarán verificadas y recibirán su aviso.`;
};

export type RejectReason = 'not_found' | 'not_university' | 'missing_data' | 'other';

export const REJECT_REASONS: { value: RejectReason; label: string }[] = [
  { value: 'not_found', label: 'No la encontramos' },
  { value: 'not_university', label: 'No es universidad' },
  { value: 'missing_data', label: 'Faltan datos' },
  { value: 'other', label: 'Otro' },
];

export const REJECT_MAX_LENGTH = 300;

/** Texto que se propone para cada motivo; se puede editar antes de mandarlo. */
export const rejectText = (reason: RejectReason, group: RequestGroup): string => {
  switch (reason) {
    case 'not_found':
      return `No encontramos una universidad con ese nombre en ${group.campuses[0]!.city}. Escribe el nombre completo, como aparece en tu credencial.`;
    case 'not_university':
      return 'Por ahora solo agregamos universidades. Si la tuya lo es, pídela otra vez con su nombre completo.';
    case 'missing_data':
      return 'Nos faltan datos para ubicarla. Pídela otra vez con el nombre completo, el campus y la ciudad.';
    case 'other':
      return '';
  }
};
