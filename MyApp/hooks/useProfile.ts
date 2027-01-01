import { useState, useCallback, useRef } from 'react';
import { Alert } from '../utils/alerts';
import { useFocusEffect } from 'expo-router';
import { UserProfile } from '../services/userService';
import { ObjectionableContentError } from '../utils/contentFilter';
import { 
  getUserProfileById, 
  updateUserProfile, 
  updateProfilePhoto,
  getUserPosts,
  checkFriendshipStatus,
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  getFriendIds,
  FriendRequestGoneError,
  FollowStatus
} from '../services/profileService';

import { MapLocation, getLocationsByUser } from '../services/mapService';
import type { Post } from '../services/postService';
import {
  getMyUniversityRequest,
  getMyVerification,
  getUniversityBadge,
  type UniversityRequest,
  type UniversityVerification,
} from '../services/universityService';
import { isVerified } from '../utils/universities';
import { logError } from '../services/monitoring';

export interface ProfileUniversity {
  /** Siglas de la universidad verificada, no la del campus elegido. */
  badge: string | null;
  /** Solo en el propio. */
  own?: { verification: UniversityVerification; request: UniversityRequest | null };
}

const loadUniversity = async (userId: string, own: boolean): Promise<ProfileUniversity> => {
  if (!own) return { badge: await getUniversityBadge(userId) };
  const [verification, request] = await Promise.all([getMyVerification(), getMyUniversityRequest(userId)]);
  return { badge: isVerified(verification) ? (verification.university ?? null) : null, own: { verification, request } };
};

/**
 * Perfil propio o ajeno con sus postales y los lugares que agregó. `error`/`reload`: fallo al cargar
 * y reintento. `friendCount` solo existe en el propio: la base no entrega las amistades de los demás.
 */
export function useProfile(userId: string, currentUserId: string | null) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [places, setPlaces] = useState<MapLocation[]>([]);
  const [friendCount, setFriendCount] = useState<number>();
  const [university, setUniversity] = useState<ProfileUniversity | null>(null);
  const [friendStatus, setFriendStatus] = useState<FollowStatus>({
    isFriend: false,
    isPending: false,
    isRequested: false
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const isOwnProfile = userId === currentUserId;

  // Solo cuenta la última carga: una lenta traería los datos de antes de lo que la persona acaba de hacer.
  const lastLoad = useRef(0);
  const loadsInFlight = useRef(0);
  
  // Cargar perfil
  const loadProfile = useCallback(async (alertOnError = false) => {
    if (!userId) return;
    const own = userId === currentUserId;
    const request = ++lastLoad.current;
    loadsInFlight.current++;
    try {
      const [userProfile, userPosts, userPlaces, status, friendIds, userUniversity] = await Promise.all([
        getUserProfileById(userId),
        getUserPosts(userId),
        // Sin sellos ni número de amigos el perfil sirve igual; los servicios ya registran el error.
        getLocationsByUser(userId).catch(() => null),
        currentUserId && !own ? checkFriendshipStatus(currentUserId, userId) : null,
        own ? getFriendIds(userId).catch(() => null) : null,
        // Si falla no se muestra nada y el perfil sigue igual.
        loadUniversity(userId, own).catch((e) => {
          logError('Error cargando la insignia de universidad', e);
          return null;
        }),
      ]);
      if (request !== lastLoad.current) return;
      setProfile(userProfile);
      setPosts(userPosts);
      if (userPlaces) setPlaces(userPlaces);
      setUniversity(userUniversity);
      if (status) setFriendStatus(status);
      if (friendIds) setFriendCount(friendIds.length);
      setError(null);
    } catch (e) {
      logError('Error cargando perfil', e);
      if (request !== lastLoad.current) return;
      setError('No pudimos cargar el perfil.');
      if (alertOnError) Alert.alert('Error', 'No pudimos actualizar el perfil. Intenta de nuevo.');
    } finally {
      loadsInFlight.current--;
      if (request === lastLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [userId, currentUserId]);

  // Después de guardar un cambio: lo que venga en camino se pidió antes, así que se descarta y se pide otra vez.
  const replaceStaleLoad = () => {
    if (loadsInFlight.current > 0) loadProfile();
  };
  
  // También al volver: pudo mandar o borrar una postal.
  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );
  
  // Refrescar perfil
  const refreshProfile = () => {
    setRefreshing(true);
    loadProfile(true);
  };

  // Reintentar tras un error (muestra el estado de carga)
  const reload = () => {
    setError(null);
    setLoading(true);
    loadProfile();
  };
  
  // Actualizar perfil
  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!currentUserId || !isOwnProfile) return;
    
    try {
      await updateUserProfile(currentUserId, updates);
      setProfile(prev => prev ? { ...prev, ...updates } : prev);
      setEditing(false);
      replaceStaleLoad();
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      logError('Error actualizando perfil', error);
      Alert.alert('Error', 'No se pudo actualizar el perfil');
    }
  };
  
  // Actualizar foto de perfil
  const updatePhoto = async (imageUri: string, onPhotoUpdated?: () => void) => {
    if (!currentUserId || !isOwnProfile) return;
    
    try {
      const photoURL = await updateProfilePhoto(currentUserId, imageUri);
      setProfile(prev => prev ? { ...prev, photo: photoURL } : prev);
      replaceStaleLoad();
      onPhotoUpdated?.();
      Alert.alert('Éxito', 'Foto de perfil actualizada');
    } catch (error) {
      logError('Error actualizando foto', error);
      Alert.alert('Error', 'No se pudo actualizar la foto de perfil');
    }
  };
  
  // Enviar solicitud de amistad
  const sendRequest = async () => {
    if (!currentUserId || isOwnProfile) return;
    
    try {
      await sendFriendRequest(currentUserId, userId);
      setFriendStatus(prev => ({ ...prev, isPending: true }));
      replaceStaleLoad();
      Alert.alert('Solicitud enviada', 'Se ha enviado una solicitud de amistad');
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        // La otra persona pudo mandarla con este perfil abierto: los botones cambian a los que tocan.
        const status = await checkFriendshipStatus(currentUserId, userId).catch(() => null);
        if (status) {
          setFriendStatus(status);
          replaceStaleLoad();
        }
        Alert.alert(
          status?.isFriend ? 'Ya son amigos' : 'Solicitud pendiente',
          status?.isFriend ? 'Ya estaban conectados.' : 'Ya hay una solicitud entre ustedes.'
        );
        return;
      }
      logError('Error enviando solicitud', error);
      Alert.alert('Error', 'No se pudo enviar la solicitud de amistad');
    }
  };
  
  // Aceptar solicitud de amistad
  const acceptRequest = async () => {
    if (!currentUserId || isOwnProfile) return;
    
    try {
      await acceptFriendRequest(currentUserId, userId);
      setFriendStatus({
        isFriend: true,
        isPending: false,
        isRequested: false
      });
      replaceStaleLoad();
      Alert.alert('Solicitud aceptada', 'Ahora son amigos');
    } catch (error) {
      if (error instanceof FriendRequestGoneError) {
        setFriendStatus({ isFriend: false, isPending: false, isRequested: false });
        replaceStaleLoad();
        Alert.alert('Solicitud no disponible', 'Ya no hay una solicitud de esta persona.');
        return;
      }
      logError('Error aceptando solicitud', error);
      Alert.alert('Error', 'No se pudo aceptar la solicitud de amistad');
    }
  };
  
  // Rechazar solicitud de amistad
  const rejectRequest = async () => {
    if (!currentUserId || isOwnProfile) return;
    
    try {
      await rejectFriendRequest(currentUserId, userId);
      setFriendStatus(prev => ({ ...prev, isRequested: false }));
      replaceStaleLoad();
      Alert.alert('Solicitud rechazada');
    } catch (error) {
      logError('Error rechazando solicitud', error);
      Alert.alert('Error', 'No se pudo rechazar la solicitud de amistad');
    }
  };
  
  // Eliminar amigo
  const deleteFriend = async () => {
    if (!currentUserId || isOwnProfile) return;
    
    try {
      await removeFriend(currentUserId, userId);
      setFriendStatus({
        isFriend: false,
        isPending: false,
        isRequested: false
      });
      replaceStaleLoad();
      Alert.alert('Amigo eliminado', 'Ya no son amigos');
    } catch (error) {
      logError('Error eliminando amigo', error);
      Alert.alert('Error', 'No se pudo eliminar el amigo');
    }
  };
  
  const removeFromFriends = () =>
    Alert.alert('Eliminar amigo', '¿Seguro que ya no quieres que sean amigos?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: deleteFriend },
    ]);
  
  return {
    profile,
    posts,
    places,
    friendCount,
    university,
    friendStatus,
    loading,
    refreshing,
    editing,
    isOwnProfile,
    error,
    reload,
    setEditing,
    refreshProfile,
    updateProfile,
    updatePhoto,
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeFromFriends
  };
}
