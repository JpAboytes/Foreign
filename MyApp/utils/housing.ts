// Vivienda y roomies: tipos, textos y reglas que no dependen del backend.

export const LISTING_KINDS = ['room', 'whole_place', 'seeking'] as const;
export type ListingKind = (typeof LISTING_KINDS)[number];

export const LISTING_KIND_LABELS: Record<ListingKind, string> = {
  room: 'Tengo cuarto',
  whole_place: 'Depa completo',
  seeking: 'Busco cuarto',
};

export const LISTING_SERVICES = ['water', 'electricity', 'internet', 'gas'] as const;
export type ListingService = (typeof LISTING_SERVICES)[number];

export const LISTING_SERVICE_LABELS: Record<ListingService, string> = {
  water: 'Agua',
  electricity: 'Luz',
  internet: 'Internet',
  gas: 'Gas',
};

export type LivingPreference = 'women' | 'men';

export const LIVING_PREFERENCE_LABELS: Record<LivingPreference, string> = {
  women: 'Mujeres',
  men: 'Hombres',
};

export type ListingStatus = 'active' | 'paused' | 'taken';

export const MAX_LISTING_PHOTOS = 6;
export const MAX_ACTIVE_LISTINGS = 3;
export const MAX_PRICE_MXN = 200000;
export const MAX_STAY_MONTHS = 24;
export const ZONE_MAX_LENGTH = 80;
export const DESCRIPTION_MAX_LENGTH = 1000;

export const HABITS = ['schedule', 'cleanliness', 'guests', 'noise', 'smoking', 'pets'] as const;
export type Habit = (typeof HABITS)[number];
export type HabitAnswer = 0 | 1 | 2;
export type HabitAnswers = Record<Habit, HabitAnswer>;

/** El orden de las opciones es el valor que se guarda (0, 1, 2). */
export const HABIT_QUESTIONS: Record<Habit, { label: string; options: readonly [string, string, string] }> = {
  schedule: { label: 'Horario', options: ['Madrugo', 'Intermedio', 'Me desvelo'] },
  cleanliness: { label: 'Limpieza', options: ['Diario', 'Cada semana', 'Cuando se puede'] },
  guests: { label: 'Visitas', options: ['Casi nunca', 'A veces', 'Seguido'] },
  noise: { label: 'Ruido', options: ['Silencio', 'Normal', 'Música y ambiente'] },
  smoking: { label: 'Fumar', options: ['Prefiero sin humo', 'Me da igual', 'Fumo'] },
  pets: { label: 'Mascotas', options: ['Prefiero sin mascotas', 'Me da igual', 'Tengo'] },
};

export type MatchLevel = 'high' | 'medium' | 'low';

export const MATCH_LEVEL_LABELS: Record<MatchLevel, string> = {
  high: 'Compatibilidad alta',
  medium: 'Compatibilidad media',
  low: 'Compatibilidad baja',
};

/** «Horario, limpieza y fumar». */
export const joinLabels = (labels: string[]): string => {
  const text =
    labels.length < 2
      ? (labels[0] ?? '')
      : `${labels.slice(0, -1).join(', ')} ${/^h?i/i.test(labels[labels.length - 1]) ? 'e' : 'y'} ${labels[labels.length - 1]}`;
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** Fecha local a `AAAA-MM-DD`. No usa toISOString: en la tarde de México ya sería el día siguiente. */
export const toDateOnly = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** `AAAA-MM-DD` a la medianoche local de ese día. */
export const fromDateOnly = (value: string): Date => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** «10 de enero», con el año solo si no es el actual. */
export const formatDateOnly = (value: string, now: Date = new Date()): string => {
  const date = fromDateOnly(value);
  const text = `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? text : `${text} de ${date.getFullYear()}`;
};

/** «Desde el 10 de enero», o «Disponible ya» si la fecha ya llegó. */
export const formatAvailability = (value: string, now: Date = new Date()): string =>
  value <= toDateOnly(now) ? 'Disponible ya' : `Desde el ${formatDateOnly(value, now)}`;

/** «$4,500 al mes»; en «Busco cuarto» el precio es un tope: «Hasta $4,000 al mes». */
export const formatPrice = (kind: ListingKind, priceMxn: number): string => {
  const amount = `$${String(priceMxn).replace(/\B(?=(\d{3})+$)/g, ',')} al mes`;
  return kind === 'seeking' ? `Hasta ${amount}` : amount;
};

export interface ListingState {
  status: ListingStatus;
  expiresAt: string;
  isHidden: boolean;
}

/** ¿La ven los demás? Mismas reglas que private.is_listing_public. */
export const isListingAvailable = (listing: ListingState, now: Date = new Date()): boolean =>
  listing.status === 'active' && !listing.isHidden && new Date(listing.expiresAt) > now;

/** ¿Cuenta para el máximo de 3? Una oculta también cuenta, igual que en la base. */
export const countsAsActive = (listing: ListingState, now: Date = new Date()): boolean =>
  listing.status === 'active' && new Date(listing.expiresAt) > now;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Estado de un anuncio propio: «Activa, vence en 2 días», «Pausada»… */
export const describeListingState = (listing: ListingState, now: Date = new Date()): string => {
  if (listing.isHidden) return 'Oculta por reportes';
  if (listing.status === 'taken') return 'Ocupada';
  const remaining = new Date(listing.expiresAt).getTime() - now.getTime();
  if (remaining <= 0) return 'Vencida';
  if (listing.status === 'paused') return 'Pausada';
  const days = Math.ceil(remaining / DAY_MS);
  return `Activa, vence en ${days} ${days === 1 ? 'día' : 'días'}`;
};

export interface ListingRequiredFields {
  zone: string;
  priceMxn: number | null;
  availableFrom: string | null;
}

/** Qué falta o está mal en el formulario, por campo. Vacío = se puede publicar. */
export const validateListing = (
  draft: ListingRequiredFields
): Partial<Record<keyof ListingRequiredFields, string>> => {
  const errors: Partial<Record<keyof ListingRequiredFields, string>> = {};
  const zone = draft.zone.trim();
  if (!zone) errors.zone = 'Escribe la zona o colonia.';
  else if (zone.length < 2 || zone.length > ZONE_MAX_LENGTH) {
    errors.zone = `La zona debe tener entre 2 y ${ZONE_MAX_LENGTH} caracteres.`;
  }
  if (draft.priceMxn === null) errors.priceMxn = 'Escribe el precio al mes.';
  else if (!Number.isInteger(draft.priceMxn) || draft.priceMxn < 1 || draft.priceMxn > MAX_PRICE_MXN) {
    errors.priceMxn = 'Escribe un precio entre $1 y $200,000, sin centavos.';
  }
  if (!draft.availableFrom) errors.availableFrom = 'Elige la fecha.';
  return errors;
};

/** Borrador que se deja escrito en el chat; nunca se envía solo. */
export const contactDraft = (zone: string): string => `Hola, vi tu publicación en ${zone}. ¿Sigue disponible?`;
