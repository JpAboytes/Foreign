import * as Crypto from 'expo-crypto';
import { supabase } from './supabase/client';
import { track } from './analyticsService';
import { uploadPrivateImage } from './imageService';
import { logError } from './monitoring';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';
import type {
  Habit,
  ListingKind,
  ListingService,
  ListingStatus,
  LivingPreference,
  MatchLevel,
} from '../utils/housing';
import type { Tables } from '../types/supabase';

const BUCKET = 'housing-photos';
// Las fotos son privadas: cada enlace dura una hora y se pide otro al volver a cargar.
const PHOTO_URL_SECONDS = 60 * 60;
const LIST_LIMIT = 100;

export interface ListingOwner {
  id: string;
  name: string;
  photoUrl?: string;
  originState?: string;
  campusLabel?: string;
}

export interface HousingListing {
  id: string;
  ownerId: string;
  owner?: ListingOwner;
  kind: ListingKind;
  campusId: string;
  campusLabel: string;
  zone: string;
  priceMxn: number;
  /** `AAAA-MM-DD` */
  availableFrom: string;
  minStayMonths: number | null;
  services: ListingService[];
  furnished: boolean;
  livingPreference: LivingPreference | null;
  description: string;
  /** `url` falta si no se pudo firmar el enlace. */
  photos: { path: string; url?: string }[];
  status: ListingStatus;
  expiresAt: string;
  isHidden: boolean;
  createdAt: string;
}

export interface ListingFilters {
  campusId: string;
  kind?: ListingKind;
  maxPriceMxn?: number;
  /** `AAAA-MM-DD`: disponible ese día o antes. */
  availableBy?: string;
}

/** Foto del formulario: ya guardada (`path`) o recién elegida (`uri`). */
export type DraftPhoto = { path: string } | { uri: string };

export interface ListingInput {
  kind: ListingKind;
  campusId: string;
  zone: string;
  priceMxn: number;
  availableFrom: string;
  minStayMonths: number | null;
  services: ListingService[];
  furnished: boolean;
  livingPreference: LivingPreference | null;
  description: string;
  photos: DraftPhoto[];
}

export interface RoommateMatch {
  level: MatchLevel;
  matches: Habit[];
  similar: Habit[];
  clashes: Habit[];
}

export type HousingRule = 'adult_confirmation_required' | 'listing_limit' | 'invalid_photo_path';

/** Regla que rechazó la base. El mensaje viene en español y se puede mostrar. */
export class HousingRuleError extends Error {
  constructor(
    public readonly rule: HousingRule,
    message: string
  ) {
    super(message);
    this.name = 'HousingRuleError';
    Object.setPrototypeOf(this, HousingRuleError.prototype);
  }
}

/** Fotos que no se pudieron subir, para que la pantalla ofrezca reintentar o quitarlas. */
export class PhotoUploadError extends Error {
  constructor(public readonly failedUris: string[]) {
    super(failedUris.length === 1 ? 'No se subió una foto.' : `No se subieron ${failedUris.length} fotos.`);
    this.name = 'PhotoUploadError';
    Object.setPrototypeOf(this, PhotoUploadError.prototype);
  }
}

const RULES: readonly string[] = [
  'adult_confirmation_required',
  'listing_limit',
  'invalid_photo_path',
] satisfies HousingRule[];

const mapHousingError = (error: { hint?: string | null; message: string }): unknown =>
  error.hint && RULES.includes(error.hint)
    ? new HousingRuleError(error.hint as HousingRule, error.message)
    : mapServerContentError(error);

const LISTING_SELECT =
  '*, campus:campuses!housing_listings_campus_id_fkey(short_name, campus), ' +
  'owner:profiles!housing_listings_owner_id_fkey(id, name, photo_url, origin_state, ' +
  'campus:campuses!profiles_campus_id_fkey(short_name, campus))';

type CampusName = Pick<Tables<'campuses'>, 'short_name' | 'campus'>;
type ListingRow = Tables<'housing_listings'> & {
  campus: CampusName | null;
  owner:
    | (Pick<Tables<'profiles'>, 'id' | 'name' | 'photo_url' | 'origin_state'> & { campus: CampusName | null })
    | null;
};

const campusName = (campus: CampusName | null): string | undefined =>
  campus ? `${campus.short_name} ${campus.campus}` : undefined;

const toListing = (row: ListingRow, urls: Map<string, string>): HousingListing => ({
  id: row.id,
  ownerId: row.owner_id,
  owner: row.owner
    ? {
        id: row.owner.id,
        name: row.owner.name || 'Usuario',
        photoUrl: row.owner.photo_url || undefined,
        originState: row.owner.origin_state || undefined,
        campusLabel: campusName(row.owner.campus),
      }
    : undefined,
  kind: row.kind as ListingKind,
  campusId: row.campus_id,
  campusLabel: campusName(row.campus) ?? '',
  zone: row.zone,
  priceMxn: row.price_mxn,
  availableFrom: row.available_from,
  minStayMonths: row.min_stay_months,
  services: row.services as ListingService[],
  furnished: row.furnished,
  livingPreference: row.living_preference as LivingPreference | null,
  description: row.description,
  photos: row.photo_paths.map((path) => ({ path, url: urls.get(path) })),
  status: row.status as ListingStatus,
  expiresAt: row.expires_at,
  isHidden: row.hidden_at !== null,
  createdAt: row.created_at,
});

// Si no se pueden firmar, el anuncio se muestra sin fotos en vez de fallar.
const signPhotos = async (paths: string[]): Promise<Map<string, string>> => {
  if (paths.length === 0) return new Map();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, PHOTO_URL_SECONDS);
  if (error) {
    logError('Error obteniendo las fotos de vivienda', error);
    return new Map();
  }
  return new Map(data.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])));
};

// Anuncios vigentes de un campus, los más recientes primero. Cada uno trae solo el enlace de su portada.
export const listListings = async (filters: ListingFilters): Promise<HousingListing[]> => {
  // La base también le entrega a cada quien sus anuncios vencidos u ocultos (y todos a un admin): aquí no van.
  let query = supabase
    .from('housing_listings')
    .select(LISTING_SELECT)
    .eq('campus_id', filters.campusId)
    .eq('status', 'active')
    .is('hidden_at', null)
    .gt('expires_at', new Date().toISOString());
  if (filters.kind) query = query.eq('kind', filters.kind);
  if (filters.maxPriceMxn) query = query.lte('price_mxn', filters.maxPriceMxn);
  if (filters.availableBy) query = query.lte('available_from', filters.availableBy);

  const { data, error } = await query.order('created_at', { ascending: false }).limit(LIST_LIMIT);
  if (error) throw error;
  const rows = (data ?? []) as unknown as ListingRow[];
  const urls = await signPhotos(rows.flatMap((row) => row.photo_paths.slice(0, 1)));
  return rows.map((row) => toListing(row, urls));
};

// null si ya no existe o si la base no deja verlo.
export const getListing = async (listingId: string): Promise<HousingListing | null> => {
  const { data, error } = await supabase
    .from('housing_listings')
    .select(LISTING_SELECT)
    .eq('id', listingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as ListingRow;
  return toListing(row, await signPhotos(row.photo_paths));
};

export const listMyListings = async (userId: string): Promise<HousingListing[]> => {
  const { data, error } = await supabase
    .from('housing_listings')
    .select(LISTING_SELECT)
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as unknown as ListingRow[];
  const urls = await signPhotos(rows.flatMap((row) => row.photo_paths.slice(0, 1)));
  return rows.map((row) => toListing(row, urls));
};

// Compatibilidad por anuncio. Falta el anuncio si uno de los dos no ha contestado sus hábitos.
export const getRoommateMatches = async (listingIds: string[]): Promise<Map<string, RoommateMatch>> => {
  if (listingIds.length === 0) return new Map();
  const { data, error } = await supabase.rpc('roommate_match', { p_listing_ids: listingIds });
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [
      row.listing_id,
      {
        level: row.level as MatchLevel,
        matches: row.matches as Habit[],
        similar: row.similar_habits as Habit[],
        clashes: row.clashes as Habit[],
      },
    ])
  );
};

const removePhotos = async (paths: string[]): Promise<void> => {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) throw error;
};

// Limpieza después de una operación que ya terminó: si falla, no cambia el resultado.
const discardPhotos = (paths: string[]): Promise<void> =>
  removePhotos(paths).catch((error) => logError('Error limpiando fotos de vivienda', error));

// Sube las fotos nuevas y devuelve todas las rutas en el orden del formulario. Si una falla, borra las demás.
const uploadDraftPhotos = async (userId: string, photos: DraftPhoto[]) => {
  const uploaded: string[] = [];
  const failedUris: string[] = [];
  const paths = await Promise.all(
    photos.map(async (photo) => {
      if ('path' in photo) return photo.path;
      const path = `${userId}/${Crypto.randomUUID()}.jpg`;
      try {
        await uploadPrivateImage(photo.uri, BUCKET, path, { width: 1200, quality: 0.8 });
        uploaded.push(path);
      } catch {
        failedUris.push(photo.uri); // uploadPrivateImage ya lo registró
      }
      return path;
    })
  );
  if (failedUris.length > 0) {
    await discardPhotos(uploaded);
    throw new PhotoUploadError(failedUris);
  }
  return { paths, uploaded };
};

const toRow = (input: ListingInput, photoPaths: string[]) => ({
  kind: input.kind,
  campus_id: input.campusId,
  zone: input.zone.trim(),
  price_mxn: input.priceMxn,
  available_from: input.availableFrom,
  min_stay_months: input.minStayMonths,
  services: input.services,
  furnished: input.furnished,
  living_preference: input.livingPreference,
  description: input.description.trim(),
  photo_paths: photoPaths,
});

// Antes de subir fotos, para no gastar datos en algo que la base va a rechazar.
const assertCleanListing = (input: ListingInput): void => {
  assertCleanContent(input.zone);
  assertCleanContent(input.description);
};

// Sin código no hubo respuesta: el anuncio pudo guardarse y borrar sus fotos lo dejaría roto.
const wasRejected = (error: { code?: string }): boolean => !!error.code;

export const createListing = async (userId: string, input: ListingInput): Promise<string> => {
  assertCleanListing(input);
  const { paths, uploaded } = await uploadDraftPhotos(userId, input.photos);
  const { data, error } = await supabase
    .from('housing_listings')
    .insert(toRow(input, paths))
    .select('id')
    .single();
  if (error) {
    if (wasRejected(error)) await discardPhotos(uploaded);
    throw mapHousingError(error);
  }
  void track('housing_listing_created');
  return data.id;
};

export const updateListing = async (
  userId: string,
  listing: Pick<HousingListing, 'id' | 'photos'>,
  input: ListingInput
): Promise<void> => {
  assertCleanListing(input);
  const { paths, uploaded } = await uploadDraftPhotos(userId, input.photos);
  // El select distingue «actualizado» de «ya no existe», que no da error.
  const { error } = await supabase
    .from('housing_listings')
    .update(toRow(input, paths))
    .eq('id', listing.id)
    .select('id')
    .single();
  if (error) {
    if (wasRejected(error)) await discardPhotos(uploaded);
    throw mapHousingError(error);
  }
  await discardPhotos(listing.photos.map((photo) => photo.path).filter((path) => !paths.includes(path)));
};

export const setListingStatus = async (listingId: string, status: ListingStatus): Promise<void> => {
  const { error } = await supabase
    .from('housing_listings')
    .update({ status })
    .eq('id', listingId)
    .select('id')
    .single();
  if (error) throw mapHousingError(error);
};

// Vuelve a estar activa por 30 días; devuelve el nuevo vencimiento.
export const renewListing = async (listingId: string): Promise<string> => {
  const { data, error } = await supabase.rpc('renew_housing_listing', { p_listing_id: listingId });
  if (error) throw mapHousingError(error);
  return data;
};

// Borra el dueño o un admin. Las fotos van primero: sin el anuncio, el admin ya no puede verlas ni borrarlas.
export const deleteListing = async (listingId: string): Promise<void> => {
  const { data, error } = await supabase
    .from('housing_listings')
    .select('photo_paths')
    .eq('id', listingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  await removePhotos(data.photo_paths);
  const { error: deleteError } = await supabase.from('housing_listings').delete().eq('id', listingId);
  if (deleteError) throw deleteError;
};

// Solo admin. Restaurar también descarta los reportes abiertos del anuncio.
export const setListingHidden = async (listingId: string, hidden: boolean): Promise<void> => {
  const { error } = await supabase.rpc('admin_set_listing_hidden', { p_listing_id: listingId, p_hidden: hidden });
  if (error) throw error;
};

/** Se abrió el chat desde un anuncio. Sin zona, precio ni hábitos. */
export const trackListingContact = (): void => {
  void track('housing_contact_started');
};
