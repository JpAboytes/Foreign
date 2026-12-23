import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';

import { uploadProfileImage } from './imageService';
import { logError } from './monitoring';
import { createOrUpdateUserProfile } from './userService';

// Foto elegida en el registro. Mientras el correo no se confirme no hay sesión para subirla,
// así que se guarda en el teléfono y se sube en el primer inicio de sesión de esa cuenta.
const STORAGE_KEY = 'pendingProfilePhoto';

interface PendingPhoto {
  userId: string;
  uri: string;
}

let uploading: Promise<string | null> | null = null;

const deleteFile = (uri: string): void => {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    logError('Error borrando la foto pendiente', error);
  }
};

const readPending = async (): Promise<PendingPhoto | null> => {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw ? (JSON.parse(raw) as PendingPhoto) : null;
};

// Guarda una copia: el selector deja la foto en caché y el sistema puede borrarla.
// Devuelve false si no se pudo guardar (el registro sigue sin foto).
export const savePendingProfilePhoto = async (userId: string, uri: string): Promise<boolean> => {
  try {
    const previous = await readPending();
    const copy = new File(Paths.document, `foto-pendiente-${Date.now()}.jpg`);
    await new File(uri).copy(copy);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, uri: copy.uri }));
    if (previous) deleteFile(previous.uri);
    return true;
  } catch (error) {
    logError('Error guardando la foto del registro', error);
    return false;
  }
};

const upload = async (userId: string, hasPhoto: boolean): Promise<string | null> => {
  try {
    const pending = await readPending();
    if (!pending || pending.userId !== userId) return null;

    // Si ya puso otra foto desde su perfil, esa manda.
    let photoURL: string | null = null;
    if (!hasPhoto) {
      photoURL = await uploadProfileImage(pending.uri, userId);
      await createOrUpdateUserProfile(userId, { photo: photoURL });
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    deleteFile(pending.uri);
    return photoURL;
  } catch (error) {
    // Se conserva para reintentar en el siguiente inicio de sesión o apertura.
    logError('Error subiendo la foto del registro', error);
    return null;
  }
};

// Sube la foto pendiente de esta cuenta, si hay. Devuelve su URL, o null si no se subió nada.
// Supabase puede emitir varios eventos de sesión seguidos: solo corre una subida a la vez.
export const uploadPendingProfilePhoto = (userId: string, hasPhoto: boolean): Promise<string | null> => {
  uploading ??= upload(userId, hasPhoto).finally(() => {
    uploading = null;
  });
  return uploading;
};
