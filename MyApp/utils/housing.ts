import { formatDateOnly, toDateOnly } from './dateOnly';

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

/** «Desde el 10 de enero», o «Disponible ya» si la fecha ya llegó. */
export const formatAvailability = (value: string, now: Date = new Date()): string =>
  value <= toDateOnly(now) ? 'Disponible ya' : `Desde el ${formatDateOnly(value, now)}`;

/** «$4,500 al mes»; en «Busco cuarto» el precio es un tope: «Hasta $4,000 al mes». */
export const formatPrice = (kind: ListingKind, priceMxn: number): string => {
  const amount = `$${String(priceMxn).replace(/\B(?=(\d{3})+$)/g, ',')} al mes`;
  return kind === 'seeking' ? `Hasta ${amount}` : amount;
};

/** Lo que cambia según el tipo: quien busca no describe un cuarto, y un depa completo no se comparte. */
export const kindFields = (kind: ListingKind) => ({
  photos: kind !== 'seeking',
  stay: kind !== 'seeking',
  services: kind !== 'seeking',
  preference: kind !== 'whole_place',
});

const LEVEL_ORDER: Record<MatchLevel, number> = { high: 0, medium: 1, low: 2 };

/** Alta, media, baja y al final los que no tienen nivel; dentro de cada uno conserva el orden. */
export const sortByMatch = <T extends { id: string }>(items: T[], levelOf: (id: string) => MatchLevel | undefined): T[] => {
  const order = (item: T) => {
    const level = levelOf(item.id);
    return level ? LEVEL_ORDER[level] : 3;
  };
  return [...items].sort((a, b) => order(a) - order(b));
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

const RENEW_WITHIN_DAYS = 7;

export type ListingAction = 'renew' | 'republish' | 'edit' | 'pause' | 'activate' | 'take' | 'delete';

/** Qué puede hacer el dueño con su anuncio, en el orden en que se muestra. */
export const listingActions = (listing: ListingState, now: Date = new Date()): ListingAction[] => {
  if (listing.isHidden) return ['edit', 'delete'];
  if (listing.status === 'taken') return ['republish', 'delete'];
  const remaining = new Date(listing.expiresAt).getTime() - now.getTime();
  if (remaining <= 0) return ['renew', 'edit', 'delete'];
  if (listing.status === 'paused') return ['activate', 'edit', 'take', 'delete'];
  const actions: ListingAction[] = ['edit', 'pause', 'take', 'delete'];
  return remaining <= RENEW_WITHIN_DAYS * DAY_MS ? ['renew', ...actions] : actions;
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
export const contactDraft = (kind: ListingKind, zone: string): string =>
  `Hola, vi tu publicación en ${zone}. ${kind === 'seeking' ? '¿Sigues buscando?' : '¿Sigue disponible?'}`;
