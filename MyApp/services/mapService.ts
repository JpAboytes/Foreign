import { supabase } from './supabase/client';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';
import { isAlreadySaved, isRejectedByDatabase } from '../utils/dbError';
import { deleteWithPhotos, removePostImages } from './postImageCleanup';
import { uploadImageToSupabase } from './imageService';
import { boundingBox } from '../utils/geo';
import type { Tables } from '../types/supabase';

import { logError } from './monitoring';
// Tipos
export interface LocationCoords {
  latitude: number;
  longitude: number;
}

// Quién ve el lugar; la base lo hace cumplir con RLS.
export type PlaceVisibility = 'community' | 'friends';

export interface PlaceAuthor {
  name: string;
  photo?: string;
  university?: string;
}

export interface MapLocation {
  id: string;
  locationId: string;
  title: string;
  description: string;
  geoPoint: LocationCoords;
  type: string[];
  imageUrl: string;
  imageUrls?: string[];
  createdBy: string;
  author?: PlaceAuthor;
  visibility: PlaceVisibility;
  rating: Array<{ userId: string; stars: number }>;
  createdAt: any;
}

interface CreateLocationInput {
  title: string;
  description: string;
  coords: LocationCoords;
  types: string[];
  visibility?: PlaceVisibility;
  rating: number;
  images?: string[];
  /** Creado en el teléfono: repetir el mismo id al reintentar evita guardarlo dos veces. */
  id?: string;
}

// Lugar con sus calificaciones en una sola consulta.
const LOCATION_SELECT = '*, map_location_ratings(user_id, stars), author:profiles!map_locations_created_by_fkey(name, photo_url, university)';

type LocationRow = Tables<'map_locations'> & {
  map_location_ratings: { user_id: string; stars: number }[];
  author?: { name: string; photo_url: string | null; university: string | null } | null;
};

export const toMapLocation = (row: LocationRow): MapLocation => ({
  id: row.id,
  locationId: row.id,
  title: row.title,
  description: row.description,
  geoPoint: { latitude: row.latitude, longitude: row.longitude },
  type: row.types,
  imageUrl: row.image_urls[0] ?? '',
  imageUrls: row.image_urls,
  createdBy: row.created_by,
  author: row.author
    ? {
        name: row.author.name || 'Usuario sin nombre',
        photo: row.author.photo_url ?? undefined,
        university: row.author.university ?? undefined,
      }
    : undefined,
  visibility: row.visibility === 'friends' ? 'friends' : 'community',
  rating: row.map_location_ratings.map((r) => ({ userId: r.user_id, stars: r.stars })),
  createdAt: row.created_at,
});

// Subir las imágenes de un lugar a la carpeta del usuario (las políticas de Storage lo exigen).
export const uploadLocationImages = async (userId: string, uris: string[]): Promise<string[]> => {
  const batch = Date.now();
  // Se espera a todas: con Promise.all, las que terminan después del primer fallo quedarían sueltas.
  const results = await Promise.allSettled(
    uris.map((uri, i) =>
      uploadImageToSupabase(uri, 'post-images', `${userId}/map/${batch}_${i}.jpg`, {
        width: 1200,
        quality: 0.8,
      })
    )
  );
  const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) {
    await removePostImages(userId, urls);
    throw failed.reason;
  }
  return urls;
};

// Crear nueva ubicación; devuelve su id
export const createLocation = async (
  userId: string,
  location: CreateLocationInput
): Promise<string> => {
  assertCleanContent(location.title);
  assertCleanContent(location.description); // antes de subir imágenes
  try {
    const imageUrls =
      location.images && location.images.length > 0
        ? await uploadLocationImages(userId, location.images)
        : [];

    const { data, error, status } = await supabase
      .from('map_locations')
      .insert({
        ...(location.id ? { id: location.id } : {}),
        created_by: userId,
        title: location.title.trim(),
        description: location.description.trim(),
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        types: location.types,
        visibility: location.visibility ?? 'community',
        image_urls: imageUrls,
      })
      .select('id')
      .single();
    const alreadySaved = !!location.id && isAlreadySaved(error);
    // Si ya estaba guardado, el lugar tiene las fotos del intento que sí llegó y las de este sobran.
    if (alreadySaved || (error && isRejectedByDatabase(error, status))) await removePostImages(userId, imageUrls);
    if (error && !alreadySaved) throw mapServerContentError(error);
    const locationId = data?.id ?? location.id!;

    const { error: ratingError } = await supabase
      .from('map_location_ratings')
      .insert({ location_id: locationId, user_id: userId, stars: location.rating });
    // La calificación también pudo llegar en el intento anterior.
    if (ratingError && !(alreadySaved && isAlreadySaved(ratingError))) {
      // No dejar un lugar sin la calificación de su autor.
      const { data: deleted, error: deleteError } = await supabase
        .from('map_locations')
        .delete()
        .eq('id', locationId)
        .select('image_urls');
      // Las fotos solo se borran si el lugar de verdad se borró.
      if (!deleteError && deleted?.length) await removePostImages(userId, deleted[0].image_urls);
      throw ratingError;
    }

    return locationId;
  } catch (error) {
    logError('Error creating location', error);
    throw error;
  }
};

// Eliminar un lugar y sus fotos (RLS: solo quien lo agregó o un admin)
export const deletePlace = (placeId: string): Promise<void> =>
  deleteWithPhotos(
    placeId,
    async () => {
      const { data, error } = await supabase
        .from('map_locations')
        .select('created_by, image_urls')
        .eq('id', placeId)
        .maybeSingle();
      if (error) throw error;
      return data && { ownerId: data.created_by, urls: data.image_urls };
    },
    () => supabase.from('map_locations').delete().eq('id', placeId)
  );

const fetchLocations = async (
  build: (q: ReturnType<typeof baseQuery>) => ReturnType<typeof baseQuery> = (q) => q
): Promise<MapLocation[]> => {
  const { data, error } = await build(baseQuery());
  if (error) throw error;
  return (data as unknown as LocationRow[]).map(toMapLocation);
};

const baseQuery = () =>
  supabase.from('map_locations').select(LOCATION_SELECT).order('created_at', { ascending: false });

// Obtener todas las ubicaciones
export const getAllLocations = async (): Promise<MapLocation[]> => {
  try {
    return await fetchLocations();
  } catch (error) {
    logError('Error getting all locations', error);
    throw error;
  }
};

// Obtener ubicaciones por usuario
export const getLocationsByUser = async (userId: string): Promise<MapLocation[]> => {
  try {
    return await fetchLocations((q) => q.eq('created_by', userId));
  } catch (error) {
    logError("Error getting locations for user", error);
    throw error;
  }
};

// Obtener ubicaciones que tengan al menos uno de los tipos
export const getLocationsByType = async (types: string[]): Promise<MapLocation[]> => {
  try {
    if (!types.length) return [];
    return await fetchLocations((q) => q.overlaps('types', types));
  } catch (error) {
    logError('Error getting locations by type', error);
    throw error;
  }
};

// Obtener ubicaciones de amigos (y las propias)
export const getFriendsLocations = async (
  userId: string,
  friendIds: string[]
): Promise<MapLocation[]> => {
  try {
    // Si no hay amigos, devolver vacío
    if (!friendIds.length) return [];
    return await fetchLocations((q) => q.in('created_by', [userId, ...friendIds]));
  } catch (error) {
    logError('Error getting friends locations', error);
    throw error;
  }
};

// Tope por consulta cuando no hay un centro con el cual acotar.
const MAX_PLACES = 500;

// Lugares alrededor de `center` más los de `authorIds` (el usuario y sus amigos), estén donde estén.
// RLS ya deja fuera los de bloqueados y los «Solo amigos» de quien no es amigo.
export const getMapPlaces = async (
  center: LocationCoords | null,
  radiusKm: number,
  authorIds: string[]
): Promise<MapLocation[]> => {
  try {
    const box = center && boundingBox(center, radiusKm);
    const [nearby, fromAuthors] = await Promise.all([
      fetchLocations((q) =>
        box
          ? q
              .gte('latitude', box.minLatitude)
              .lte('latitude', box.maxLatitude)
              .gte('longitude', box.minLongitude)
              .lte('longitude', box.maxLongitude)
              .limit(MAX_PLACES)
          : q.limit(MAX_PLACES)
      ),
      authorIds.length ? fetchLocations((q) => q.in('created_by', authorIds).limit(MAX_PLACES)) : [],
    ]);
    return [...new Map([...nearby, ...fromAuthors].map((place) => [place.id, place])).values()];
  } catch (error) {
    logError('Error obteniendo los lugares del mapa', error);
    throw error;
  }
};
