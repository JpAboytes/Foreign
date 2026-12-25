import { supabase } from './supabase/client';

import { logError } from './monitoring';

const PUBLIC_PATH = '/storage/v1/object/public/post-images/';

// Ruta dentro de post-images. null si la URL no es de una foto en la carpeta del autor: quien publica puede guardar
// cualquier URL, y sin esto podría hacer que un admin borrara la foto de alguien más.
const ownedPath = (url: string | null | undefined, ownerId: string): string | null => {
  const start = url?.indexOf(PUBLIC_PATH) ?? -1;
  if (!url || start < 0) return null;
  try {
    const path = decodeURIComponent(url.slice(start + PUBLIC_PATH.length).split(/[?#]/)[0]);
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
  const paths = [...new Set(urls.map((url) => ownedPath(url, ownerId)).filter((path) => path !== null))];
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
