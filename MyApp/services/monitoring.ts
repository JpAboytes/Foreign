import * as Sentry from '@sentry/react-native';

import { ObjectionableContentError, isServerObjectionableContentError } from '../utils/contentFilter';

/**
 * Monitoreo de errores (Sentry). Único módulo que importa el SDK: las pantallas y hooks usan
 * `captureError`. Sin `EXPO_PUBLIC_SENTRY_DSN` todo es no-op (la app funciona sin cuenta de Sentry).
 */

const getDsn = (): string | undefined => process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() || undefined;

let initialized = false;

export function initMonitoring(): void {
  const dsn = getDsn();
  if (!dsn || initialized) return;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV || (__DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    // En desarrollo solo se activa si hay DSN (ya validado arriba).
    enabled: true,
  });
  initialized = true;
}

/** Reporta un error; no hace nada si el monitoreo no está inicializado (sin DSN). */
export function captureError(error: unknown, context?: Record<string, unknown>): void {
  if (!getDsn()) return;
  Sentry.captureException(error, context ? { extra: context } : undefined);
}

/**
 * Registra un error capturado: en desarrollo lo imprime y siempre lo reporta a Sentry (si hay DSN).
 * `context` no debe incluir PII (ids de usuario, correos, textos de mensajes, listas de amigos).
 */
export function logError(message: string, error?: unknown, context?: Record<string, unknown>): void {
  if (__DEV__) console.error(message, error);
  // El rechazo del filtro de contenido es un caso esperado (el usuario ve el aviso), no un error de la app.
  if (error instanceof ObjectionableContentError || isServerObjectionableContentError(error)) return;
  captureError(error ?? new Error(message), { message, ...context });
}

/**
 * Advertencia no fatal: en desarrollo escribe en consola; con DSN deja un breadcrumb en Sentry.
 * `context` no debe incluir PII.
 */
export function logWarning(message: string, context?: Record<string, unknown>): void {
  if (__DEV__) console.warn(message);
  if (!getDsn()) return;
  Sentry.addBreadcrumb({ level: 'warning', message, data: context });
}

/** Envuelve el componente raíz con Sentry; sin DSN devuelve el componente tal cual. */
export function wrapRoot<T extends React.ComponentType<any>>(component: T): T {
  if (!getDsn()) return component;
  return Sentry.wrap(component) as unknown as T;
}
