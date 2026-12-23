import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import type { Coords } from '../utils/geo';

import { logWarning } from '../services/monitoring';

/** `denied`: sin permiso. `unavailable`: con permiso, pero el teléfono no dio la ubicación. */
export type LocationStatus = 'loading' | 'ready' | 'denied' | 'unavailable';

const TIMEOUT_MS = 8000;

const readPosition = async (): Promise<Coords> => {
  const known = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 }).catch(() => null);
  if (known) return known.coords;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({}),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('La ubicación tardó demasiado')), TIMEOUT_MS);
      }),
    ]);
    return position.coords;
  } finally {
    clearTimeout(timer);
  }
};

/** Ubicación del teléfono. Nunca se queda cargando: sin permiso o sin señal, avisa con `status`. */
export function useUserLocation() {
  const [location, setLocation] = useState<Coords | null>(null);
  const [status, setStatus] = useState<LocationStatus>('loading');
  const mounted = useRef(true);

  const load = useCallback(async (permission: Location.LocationPermissionResponse) => {
    if (!permission.granted) {
      if (mounted.current) setStatus('denied');
      return;
    }
    try {
      const { latitude, longitude } = await readPosition();
      if (!mounted.current) return;
      setLocation({ latitude, longitude });
      setStatus('ready');
    } catch (error) {
      logWarning('No se pudo obtener la ubicación', { error: String(error) });
      if (mounted.current) setStatus('unavailable');
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    Location.requestForegroundPermissionsAsync()
      .then(load)
      .catch(() => mounted.current && setStatus('unavailable'));
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // Al volver de los ajustes del teléfono puede que ya haya permiso.
  useEffect(() => {
    if (status !== 'denied') return;
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.granted) await load(permission);
    });
    return () => subscription.remove();
  }, [status, load]);

  /** Botón «Activar»: pide permiso o, si ya no se puede pedir, abre los ajustes. */
  const request = useCallback(async () => {
    const current = await Location.getForegroundPermissionsAsync();
    if (!current.granted && !current.canAskAgain) {
      await Linking.openSettings();
      return;
    }
    await load(current.granted ? current : await Location.requestForegroundPermissionsAsync());
  }, [load]);

  return { location, status, request };
}
