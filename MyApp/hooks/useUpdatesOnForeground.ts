import { useEffect } from 'react';
import { AppState } from 'react-native';
import { checkForUpdateAndReload } from '../services/updatesService';

/** Verifica updates OTA al montar y cada vez que la app vuelve a primer plano (con throttle). */
export function useUpdatesOnForeground(): void {
  useEffect(() => {
    void checkForUpdateAndReload();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkForUpdateAndReload();
    });
    return () => sub.remove();
  }, []);
}
