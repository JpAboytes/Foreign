import { supabase } from './supabase/client';

import { logError } from './monitoring';

// Ruta de una foto dentro de su bucket público. null si la URL no es de una foto en la carpeta del autor: quien publica
// puede guardar cualquier URL, y sin esto podría hacer que un admin borrara la foto de alguien más.
export const ownedPath = (
  bucket: 'avatars' | 'post-images',
  url: string | null | undefined,
  ownerId: string
): string | null => {
  const publicPath = `/storage/v1/object/public/${bucket}/`;
  const start = url?.indexOf(publicPath) ?? -1;
  if (!url || start < 0) return null;
  try {
    const path = decodeURIComponent(url.slice(start + publicPath.length).split(/[?#]/)[0]);
    return path.startsWith(`${ownerId}/`) ? path : null;
  } catch {
    return null;
  }
};

/**
 * Borra de Storage las fotos de una publicación o un lugar ya eliminado: el bucket es público y, si no, se siguen viendo
 * por su URL. No lanza, porque el contenido ya se borró; el fallo solo se registra.
 */
export const removePostImages = async (ownerId: string, urls: (string | null | undefined)[]): Promise<void> => {
  const paths = [...new Set(urls.map((url) => ownedPath('post-images', url, ownerId)).filter((path) => path !== null))];
  if (paths.length === 0) return;
  try {
    const { data, error } = await supabase.storage.from('post-images').remove(paths);
    if (error) throw error;
    // Sin permiso, Storage no da error: responde con menos archivos de los pedidos.
    if ((data?.length ?? 0) < paths.length) throw new Error('Storage no borró todas las fotos');
  } catch (error) {
    logError('Error borrando fotos de contenido eliminado', error);
  }
};

type ContentPhotos = { ownerId: string; urls: (string | null | undefined)[] };

// Fotos de lo que se mandó borrar sin saber si se borró. Si al reintentar el contenido ya no está, todavía hay que quitarlas.
const unconfirmed = new Map<string, ContentPhotos>();

/**
 * Borra una publicación o un lugar y después sus fotos. Si se pierde la respuesta pero sí se borró, no es una falla, y las
 * fotos también se quitan. `read` devuelve null si el contenido ya no existe; `remove`, el error de la base.
 */
export const deleteWithPhotos = async (
  id: string,
  read: () => Promise<ContentPhotos | null>,
  remove: () => PromiseLike<{ error: unknown }>
): Promise<void> => {
  const photos = (await read()) ?? unconfirmed.get(id);
  if (!photos) return;
  const { error } = await remove();
  if (error) {
    let current: ContentPhotos | null;
    try {
      current = await read();
    } catch {
      unconfirmed.set(id, photos);
      throw error;
    }
    if (current) throw error;
  }
  unconfirmed.delete(id);
  await removePostImages(photos.ownerId, photos.urls);
};
