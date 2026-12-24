import { useState, useEffect, useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUser } from '../context/UserContext';
import { Campus, getCampus } from '../services/campusService';
import { getUserProfile } from '../services/userService';
import { getFriendIds } from '../services/profileService';
import { MapLocation, getMapPlaces } from '../services/mapService';
import type { Coords } from '../utils/geo';
import { NEARBY_KM } from '../utils/places';
import type { LocationStatus } from './useUserLocation';

import { logError } from '../services/monitoring';
export type MapFriend = { id: string; name: string; photo?: string };
export type FriendsStatus = 'loading' | 'ready' | 'error';

const NO_IDS: string[] = [];

/**
 * Lugares y amigos del mapa. «Cerca» se mide desde el campus; sin campus, desde la ubicación del
 * teléfono. `ready` indica que ya se sabe dónde abrir el mapa.
 */
export function useMapData(userLocation: Coords | null, locationStatus: LocationStatus) {
  const { user, userProfile, loading: loadingUser } = useUser();
  const currentUserId = user?.id ?? null;
  const campusId = userProfile?.campusId ?? null;

  const [campus, setCampus] = useState<Campus | null>(null);
  const [resolvedCampusId, setResolvedCampusId] = useState<string | null>(null);
  const [campusFailed, setCampusFailed] = useState(false);
  const [campusAttempt, setCampusAttempt] = useState(0);
  const opened = useRef(false);
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // null mientras no se sabe quiénes son.
  const [friendIds, setFriendIds] = useState<string[] | null>(null);
  const [friends, setFriends] = useState<MapFriend[]>([]);
  const [friendsStatus, setFriendsStatus] = useState<FriendsStatus>('loading');
  const [friendsAttempt, setFriendsAttempt] = useState(0);
  const friendsFailed = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const lastFetch = useRef(0);

  // Si el campus no carga, el mapa abre igual con la ubicación o la vista general.
  useEffect(() => {
    let cancelled = false;
    if (!campusId) {
      setCampus(null);
      setCampusFailed(false);
      return;
    }
    getCampus(campusId)
      .then(
        (result) => ({ result, failed: false }),
        () => ({ result: null, failed: true })
      )
      .then(({ result, failed }) => {
        if (cancelled) return;
        setCampus(result);
        setCampusFailed(failed);
        setResolvedCampusId(campusId);
      });
    return () => {
      cancelled = true;
    };
  }, [campusId, campusAttempt]);

  // Una vez abierto ya no se cierra: el perfil se recarga al renovar la sesión y desmontaría el mapa.
  if (!loadingUser && locationStatus !== 'loading' && (!campusId || resolvedCampusId === campusId)) {
    opened.current = true;
  }
  const ready = opened.current;
  const origin = campus ?? userLocation;
  const latitude = origin?.latitude;
  const longitude = origin?.longitude;

  const fetchLocations = useCallback(async () => {
    if (!ready || !currentUserId) return;
    const request = ++lastFetch.current;
    try {
      const ids = await getFriendIds(currentUserId);
      const center = latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null;
      const places = await getMapPlaces(center, NEARBY_KM, [currentUserId, ...ids]);
      if (request !== lastFetch.current) return;
      // Mismo arreglo si no cambió: evita volver a pedir los nombres de los amigos.
      setFriendIds((prev) => (prev?.join() === ids.join() ? prev : ids));
      if (friendsFailed.current) setFriendsAttempt((n) => n + 1);
      setLocations(places);
      setError(null);
    } catch (err) {
      logError('Error cargando lugares', err);
      if (request !== lastFetch.current) return;
      setError('No se pudieron cargar los lugares. Revisa tu conexión e inténtalo de nuevo.');
    }
    setIsLoading(false);
  }, [ready, currentUserId, latitude, longitude]);

  // También al volver a la pestaña: pudo bloquear a alguien o hacer una amistad nueva.
  useFocusEffect(
    useCallback(() => {
      fetchLocations();
    }, [fetchLocations])
  );

  // Nombres de los amigos, para pedir raite
  useEffect(() => {
    if (!friendIds) return;
    let cancelled = false;
    friendsFailed.current = false;
    setFriendsStatus('loading');
    Promise.all(friendIds.map((id) => getUserProfile(id)))
      .then((profiles) => {
        if (cancelled) return;
        setFriends(
          profiles.flatMap((profile) =>
            profile ? [{ id: profile.uid, name: profile.name || 'Usuario sin nombre', photo: profile.photo }] : []
          )
        );
        setFriendsStatus('ready');
      })
      .catch((err) => {
        logError('Error cargando amigos', err);
        if (cancelled) return;
        friendsFailed.current = true;
        setFriendsStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [friendIds, friendsAttempt]);

  const reload = useCallback(() => {
    setError(null);
    setIsLoading(true);
    if (campusFailed) setCampusAttempt((n) => n + 1);
    fetchLocations();
  }, [fetchLocations, campusFailed]);

  return {
    ready,
    campus,
    campusFailed,
    center: origin,
    university: userProfile?.university,
    locations,
    isLoading,
    error,
    reload,
    currentUserId,
    friendIds: friendIds ?? NO_IDS,
    friends,
    // Sin saber quiénes son, el error de los lugares también es el de los amigos.
    friendsStatus: !friendIds && error ? ('error' as const) : friendsStatus,
    fetchLocationsAgain: fetchLocations,
  };
}
