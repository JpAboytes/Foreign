import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase/client';
import { captureError } from './monitoring';

/**
 * Analítica básica propia (tabla `analytics_events`, sin PII). Nunca lanza ni bloquea la UI.
 * No-op sin sesión, con `EXPO_PUBLIC_ANALYTICS_ENABLED=false`, o en `__DEV__` salvo que valga 'true'.
 */

export type AnalyticsProps = Record<string, string | number | boolean>;

const MAX_PROPS = 10;
const MAX_STRING = 100;

const isEnabled = (): boolean => {
  const flag = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED?.trim();
  if (flag === 'false') return false;
  if (__DEV__ && flag !== 'true') return false;
  return true;
};

/** Conserva solo string (<=100), number finito y boolean; máximo 10 claves. */
export const sanitizeProps = (props?: Record<string, unknown>): AnalyticsProps => {
  const out: AnalyticsProps = {};
  if (!props) return out;
  let count = 0;
  for (const [key, value] of Object.entries(props)) {
    if (count >= MAX_PROPS) break;
    if (typeof value === 'string') {
      if (value.length > MAX_STRING) continue;
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
    } else if (typeof value !== 'boolean') {
      continue;
    }
    out[key] = value;
    count++;
  }
  return out;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_RE = /^\d+$/;

/** Reemplaza segmentos que parecen IDs (uuid o numéricos) por ':id'; quita query y hash. */
export const normalizePath = (pathname: string): string => {
  const clean = pathname.split(/[?#]/)[0];
  const segments = clean.split('/').map((s) => (UUID_RE.test(s) || NUMERIC_RE.test(s) ? ':id' : s));
  return segments.join('/') || '/';
};

export const track = async (name: string, props?: Record<string, unknown>): Promise<void> => {
  try {
    if (!isEnabled()) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const version = Constants.expoConfig?.version;
    const { error } = await supabase.from('analytics_events').insert({
      name,
      props: sanitizeProps(props),
      platform: Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web' ? Platform.OS : null,
      app_version: version ? version.slice(0, 32) : null,
    });
    if (error) captureError(error, { source: 'analytics', event: name });
  } catch (error) {
    try {
      captureError(error, { source: 'analytics', event: name });
    } catch {
      // La analítica nunca debe afectar a la app.
    }
  }
};

let lastScreen: string | null = null;

export const trackScreen = (pathname: string): Promise<void> => {
  const screen = normalizePath(pathname);
  if (screen === lastScreen) return Promise.resolve();
  lastScreen = screen;
  return track('screen_view', { screen });
};

/** Solo para pruebas. */
export const __resetAnalyticsForTests = (): void => {
  lastScreen = null;
};
