import * as Crypto from 'expo-crypto';
import { supabase } from './supabase/client';
import { uploadPrivateImage, type PrivateBucket } from './imageService';
import { logError } from './monitoring';

// Cada enlace dura una hora y se pide otro al volver a cargar.
const PHOTO_URL_SECONDS = 60 * 60;

/** Foto del formulario: ya guardada (`path`) o recién elegida (`uri`). */
export type DraftPhoto = { path: string } | { uri: string };

/** Fotos que no se pudieron subir, para que la pantalla ofrezca reintentar o quitarlas. */
export class PhotoUploadError extends Error {
  constructor(public readonly failedUris: string[]) {
    super(failedUris.length === 1 ? 'No se subió una foto.' : `No se subieron ${failedUris.length} fotos.`);
    this.name = 'PhotoUploadError';
    Object.setPrototypeOf(this, PhotoUploadError.prototype);
  }
}

// Sin código no hubo respuesta: pudo guardarse y borrar sus fotos lo dejaría roto.
export const wasRejected = (error: { code?: string }): boolean => !!error.code;

/** Fotos de un bucket privado, guardadas en `<id de la persona>/<archivo>`. */
export const privatePhotos = (bucket: PrivateBucket) => {
  // Si no se pueden firmar, el contenido se muestra sin fotos en vez de fallar.
  const sign = async (paths: string[]): Promise<Map<string, string>> => {
    if (paths.length === 0) return new Map();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, PHOTO_URL_SECONDS);
    if (error) {
      logError(`Error obteniendo fotos de ${bucket}`, error);
      return new Map();
    }
    return new Map(data.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])));
  };

  const remove = async (paths: string[]): Promise<void> => {
    if (paths.length === 0) return;
    const { error } = await supabase.storage.from(bucket).remove(paths);
    if (error) throw error;
  };

  // Limpieza después de una operación que ya terminó: si falla, no cambia el resultado.
  const discard = (paths: string[]): Promise<void> =>
    remove(paths).catch((error) => logError(`Error limpiando fotos de ${bucket}`, error));

  // Sube las fotos nuevas y devuelve todas las rutas en el orden del formulario. Si una falla, borra las demás.
  const upload = async (userId: string, photos: DraftPhoto[]) => {
    const uploaded: string[] = [];
    const failedUris: string[] = [];
    const paths = await Promise.all(
      photos.map(async (photo) => {
        if ('path' in photo) return photo.path;
        const path = `${userId}/${Crypto.randomUUID()}.jpg`;
        try {
          await uploadPrivateImage(photo.uri, bucket, path, { width: 1200, quality: 0.8 });
          uploaded.push(path);
        } catch {
          failedUris.push(photo.uri); // uploadPrivateImage ya lo registró
        }
        return path;
      })
    );
    if (failedUris.length > 0) {
      await discard(uploaded);
      throw new PhotoUploadError(failedUris);
    }
    return { paths, uploaded };
  };

  return { sign, remove, discard, upload };
};
