import * as Sentry from '@sentry/react-native';

import { ObjectionableContentError, isServerObjectionableContentError } from '../utils/contentFilter';
import { scrubEvent, scrubValue } from '../utils/scrubUrls';

/**
 * Monitoreo de errores (Sentry). Único módulo que importa el SDK: las pantallas y hooks usan
 * `captureError`. Sin `EXPO_PUBLIC_SENTRY_DSN` todo es no-op (la app funciona sin cuenta de Sentry).
 */

const getDsn = (): string | undefined => process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() || undefined;

let initialized = false;

/** Si la limpieza falla, el dato se descarta: nunca se envía sin filtrar. */
function scrubOrDrop<T extends object>(data: T, scrub: (value: T) => T): T | null {
  try {
    return scrub(data);
  } catch {
    return null;
  }
}

export function initMonitoring(): void {
  const dsn = getDsn();
  if (!dsn || initialized) return;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV || (__DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    // Limpieza de URLs, tokens y claves en todo lo que sale desde JS. Los crashes nativos no pasan
    // por estos hooks: por eso se apagan los breadcrumbs de red del SDK de iOS, que llevan la query
    // (los de JS ya se sincronizan limpios con el SDK nativo).
    enableNetworkBreadcrumbs: false,
    beforeBreadcrumb: (breadcrumb) => scrubOrDrop(breadcrumb, scrubValue),
    beforeSend: (event) => scrubOrDrop(event, scrubEvent),
    beforeSendTransaction: (event) => scrubOrDrop(event, scrubEvent),
    // Cubre los spans que se envían fuera de una transacción. Aquí el SDK no permite descartar el
    // span, así que ante un fallo se manda sin descripción ni atributos.
    beforeSendSpan: (span) => scrubOrDrop(span, scrubValue) ?? { ...span, description: undefined, data: {} },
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
  // Los toques dejan un breadcrumb: sin el texto de los hijos, que puede ser un mensaje o un nombre.
  return Sentry.wrap(component, {
    touchEventBoundaryProps: { extractTextFromChildren: false },
  }) as unknown as T;
}
