/**
 * Limpieza de secretos y datos personales antes de mandar telemetría. Funciones puras, sin SDK.
 * De toda URL con esquema quita usuario, query y fragmento; además redacta claves y tokens sueltos.
 */

const FILTERED = '[Filtered]';
const MAX_DEPTH = 12;

// Sin cuantificadores anidados: cada expresión consume su token completo (sin backtracking costoso).
const URL_PATTERN = /[a-z][a-z0-9+.-]{0,40}:\/{1,3}[^\s<>"`]*/gi;
const JWT_PATTERN = /\beyJ[\w-]*(?:\.[\w-]*){0,4}/g;
const BEARER_PATTERN = /\b(bearer)\s+[\w.~+/=-]{12,}/gi;
const API_KEY_PATTERN = /\b(?:AIza[\w-]{20,}|sb_secret_[\w-]+|sb_publishable_[\w-]+)/g;
// `nombre=valor`. El prefijo evita tocar `error.code=…` o `zipcode=…`.
const ASSIGN_PATTERN =
  /(^|[^\w.-])((?:api_?key|key|access_token|refresh_token|provider_token|provider_refresh_token|id_token|token|code_verifier|code|password)=)(?!\[Filtered\])[^\s&#"'<>,;)}\]]+/gi;
// `nombre: valor` solo con nombres inequívocos: "duplicate key: …" o "code: 23505" no se tocan.
const COLON_PATTERN =
  /((?:access_token|refresh_token|provider_token|provider_refresh_token|id_token|api_?key|code_verifier|password)["']?\s{0,5}:\s{0,5}["']?)(?!\[Filtered\])[^\s&#"',;}\]]+/gi;
// JSON: el valor entrecomillado completo (`code` queda fuera: es el código de error de Supabase).
const JSON_PATTERN =
  /(["'](?:api_?key|key|access_token|refresh_token|provider_token|provider_refresh_token|id_token|token|code_verifier|password)["']\s{0,5}:\s{0,5}(["']))(?:(?!\2)[^\\]|\\.)*/gi;

/** Propiedades cuyo valor se redacta completo, sea cual sea su forma. */
const SENSITIVE_KEY =
  /^(key|api_?key|access_token|refresh_token|provider_token|provider_refresh_token|id_token|token|code_verifier|password|authorization|cookie)$/i;
/** Propiedades que solo contienen query o fragmento: se eliminan. */
const QUERY_KEY = /^((http|url)\.(query|fragment)|query_string)$/i;
/** Campos de un stack frame que Sentry necesita intactos para aplicar los sourcemaps. */
const FRAME_KEYS = new Set(['filename', 'abs_path', 'module', 'function', 'debug_id']);
/** Partes del evento que no llevan datos de la app y no deben alterarse. */
const UNTOUCHED_EVENT_KEYS = new Set(['event_id', 'debug_meta', 'sdk', 'sdkProcessingMetadata']);

const stripUrl = (url: string): string => {
  const cut = url.search(/[?#]/);
  return (cut === -1 ? url : url.slice(0, cut)).replace(/^([^:]+:\/+)[^/@]*@/, '$1');
};

export function scrubString(text: string): string {
  return text
    .replace(URL_PATTERN, stripUrl)
    .replace(JWT_PATTERN, (match) => (match.split('.').length >= 3 ? FILTERED : match))
    .replace(BEARER_PATTERN, `$1 ${FILTERED}`)
    .replace(API_KEY_PATTERN, FILTERED)
    .replace(ASSIGN_PATTERN, `$1$2${FILTERED}`)
    .replace(JSON_PATTERN, `$1${FILTERED}`)
    .replace(COLON_PATTERN, `$1${FILTERED}`);
}

/**
 * Devuelve una copia limpia; no modifica el original. Lo que excede la profundidad se descarta.
 * `parent` es el nombre de la propiedad que contiene a `value` (para reconocer `stacktrace.frames`).
 */
function walk(value: unknown, depth: number, ancestors: Set<object>, parent = '', inFrame = false): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (typeof value === 'function') return '[Function]';
  if (value === null || typeof value !== 'object') return value;
  if (ancestors.has(value)) return '[Circular]';
  if (depth >= MAX_DEPTH) return '[Truncated]';

  ancestors.add(value);
  try {
    // URL, Date y similares: se limpia lo que se serializaría.
    const { toJSON } = value as { toJSON?: unknown };
    if (typeof toJSON === 'function') return walk(toJSON.call(value), depth + 1, ancestors, parent, inFrame);
    if (Array.isArray(value)) {
      return value.map((item) => walk(item, depth + 1, ancestors, parent, inFrame));
    }
    // En un Error, message y stack no son enumerables.
    const source: Record<string, unknown> =
      value instanceof Error
        ? { ...value, name: value.name, message: value.message, stack: value.stack, cause: (value as { cause?: unknown }).cause }
        : (value as Record<string, unknown>);
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
      if (key === '__proto__' || QUERY_KEY.test(key)) continue;
      const item = source[key];
      if (inFrame && FRAME_KEYS.has(key)) result[key] = item;
      else if (SENSITIVE_KEY.test(key) && item != null) result[key] = FILTERED;
      else {
        const isFrames = key === 'frames' && parent === 'stacktrace';
        result[scrubString(key)] = walk(item, depth + 1, ancestors, key, inFrame || isFrames);
      }
    }
    return result;
  } finally {
    ancestors.delete(value);
  }
}

export function scrubValue<T>(value: T): T {
  return walk(value, 0, new Set()) as T;
}

/**
 * Limpia un evento de error o de transacción. Conserva ids, debug_meta y los campos de los frames.
 * Del contexto de muestreo (viaja en el encabezado del envelope) limpia el nombre de la transacción.
 */
export function scrubEvent<T extends object>(event: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) {
    result[key] = UNTOUCHED_EVENT_KEYS.has(key) ? value : walk(value, 0, new Set(), key);
  }
  const metadata = result.sdkProcessingMetadata as { dynamicSamplingContext?: { transaction?: string } } | undefined;
  const dsc = metadata?.dynamicSamplingContext;
  if (dsc?.transaction) {
    result.sdkProcessingMetadata = {
      ...metadata,
      dynamicSamplingContext: { ...dsc, transaction: scrubString(dsc.transaction) },
    };
  }
  return result as T;
}
