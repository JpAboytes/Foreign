import * as Updates from 'expo-updates';
import { captureError } from './monitoring';

/**
 * OTA con EAS Update (canal `production` para hotfixes). Único módulo que importa expo-updates.
 *
 * Política: al arrancar y al volver a primer plano se busca un update; si existe se descarga y se
 * aplica en el siguiente arranque en frío. Solo se recarga de inmediato si el update es crítico
 * (`extra.critical === true` en la config con la que se publicó; ver docs/release/eas-update.md).
 */

/** Tiempo mínimo entre verificaciones (arranque + primer plano). */
export const UPDATE_CHECK_THROTTLE_MS = 15 * 60 * 1000;

let lastCheckAt: number | null = null;
let inFlight = false;

/** Solo para tests. */
export function __resetUpdatesStateForTests(): void {
  lastCheckAt = null;
  inFlight = false;
}

/** El manifest trae `critical` en `extra` (plano) o dentro de la config de Expo publicada. */
export function isCriticalManifest(manifest: unknown): boolean {
  const extra = (manifest as any)?.extra;
  return extra?.critical === true || extra?.expoClient?.extra?.critical === true;
}

/**
 * Busca, descarga y (si es crítico) aplica un update. No hace nada en desarrollo, si expo-updates
 * está deshabilitado o si se verificó hace menos de 15 min. Nunca lanza.
 */
export async function checkForUpdateAndReload(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) return;
  const now = Date.now();
  if (inFlight || (lastCheckAt !== null && now - lastCheckAt < UPDATE_CHECK_THROTTLE_MS)) return;
  inFlight = true;
  lastCheckAt = now;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return;
    const fetched = await Updates.fetchUpdateAsync();
    if (fetched.isNew === false) return;
    if (isCriticalManifest(fetched.manifest ?? check.manifest)) {
      await Updates.reloadAsync();
    }
  } catch (error) {
    captureError(error, { source: 'updatesService.checkForUpdateAndReload' });
  } finally {
    inFlight = false;
  }
}
