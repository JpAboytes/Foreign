import { supabase } from './supabase/client';
import { ownedPath } from './postImageCleanup';

import { logError } from './monitoring';

const BUCKET = 'avatars';
const PAGE = 100;

// Nombre que pone uploadProfileImage: avatar-<milisegundos>.jpg.
const uploadedAt = (name: string): number => Number(/^avatar-(\d+)\.jpg$/.exec(name)?.[1] ?? NaN);

/**
 * Borra de Storage las fotos de perfil anteriores a `currentUrl`: el bucket es público y, si no, se siguen viendo por su
 * URL. Solo borra las más viejas, para no llevarse una que se acabe de subir y falte guardar en el perfil.
 * No lanza, porque la foto nueva ya se guardó; el fallo solo se registra y se reintenta en el siguiente cambio.
 */
export const removePreviousAvatars = async (userId: string, currentUrl: string | null | undefined): Promise<void> => {
  // Sin foto propia en Storage (p. ej. la de Google) no hay con qué comparar.
  const current = uploadedAt(ownedPath(BUCKET, currentUrl, userId)?.slice(userId.length + 1) ?? '');
  if (Number.isNaN(current)) return;
  try {
    const { data: files, error } = await supabase.storage.from(BUCKET).list(userId, { limit: PAGE });
    if (error) throw error;
    const previous = files.filter((file) => uploadedAt(file.name) < current).map((file) => `${userId}/${file.name}`);
    if (previous.length === 0) return;
    const { data: removed, error: removeError } = await supabase.storage.from(BUCKET).remove(previous);
    if (removeError) throw removeError;
    // Sin permiso, Storage no da error: responde con menos archivos de los pedidos.
    if ((removed?.length ?? 0) < previous.length) throw new Error('Storage no borró todas las fotos');
  } catch (error) {
    logError('Error borrando fotos de perfil anteriores', error);
  }
};
