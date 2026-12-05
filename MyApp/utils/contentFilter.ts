import { OBJECTIONABLE_TERMS } from './contentFilterTerms';

/**
 * Filtro de contenido ofensivo (Apple 1.2 / Google UGC). Es una barrera del
 * cliente; no sustituye la moderación (reportes) ni una validación en servidor.
 */

export const OBJECTIONABLE_CONTENT_MESSAGE = 'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.';

export class ObjectionableContentError extends Error {
  constructor(message: string = OBJECTIONABLE_CONTENT_MESSAGE) {
    super(message);
    this.name = 'ObjectionableContentError';
    Object.setPrototypeOf(this, ObjectionableContentError.prototype);
  }
}

const LEET: Record<string, string> = { '4': 'a', '3': 'e', '1': 'i', '0': 'o', '5': 's', '@': 'a', $: 's' };

// Minúsculas, sin acentos (conserva la ñ), leetspeak resuelto y solo letras.
const normalize = (raw: string): string => {
  const lowered = raw.toLowerCase().replace(/ñ/g, '\u0001');
  const stripped = lowered.normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'ñ');
  let out = '';
  for (const ch of stripped) {
    const mapped = LEET[ch] ?? ch;
    if (/[a-zñ]/.test(mapped)) out += mapped;
  }
  return out;
};

// Letras distintas consecutivas + cuántas veces se repite cada una.
// "putoooo" y "puto" comparten letras; "nigger" (g x2) no coincide con "niger" (país).
interface Runs {
  chars: string;
  counts: number[];
}

const toRuns = (s: string): Runs => {
  let chars = '';
  const counts: number[] = [];
  for (const ch of s) {
    if (chars.endsWith(ch) && chars.length > 0) counts[counts.length - 1] += 1;
    else {
      chars += ch;
      counts.push(1);
    }
  }
  return { chars, counts };
};

const runsMatch = (text: Runs, term: Runs): boolean =>
  text.chars === term.chars && term.counts.every((c, i) => text.counts[i] >= c);

// Variantes de plural: "putas" -> "puta", "maricones" -> "maricon".
const runVariants = (s: string): Runs[] => {
  const variants = [toRuns(s)];
  if (s.length > 3 && s.endsWith('s')) variants.push(toRuns(s.slice(0, -1)));
  if (s.length > 4 && s.endsWith('es')) variants.push(toRuns(s.slice(0, -2)));
  return variants;
};

interface Term {
  label: string;
  words: Runs[];
}

const TERMS: Term[] = OBJECTIONABLE_TERMS.map((label) => ({
  label,
  words: label.split(' ').map((w) => toRuns(normalize(w))),
}));

interface Entry {
  start: number;
  end: number;
  variants: Runs[][]; // por cada forma alternativa de la palabra, sus variantes de plural
}

const SEP = '.\\-_*\'’·';
const WORD_CHAR = '\\p{L}\\p{N}@$';
const CHUNK_RE = new RegExp(`[${WORD_CHAR}]+(?:[${SEP}][${WORD_CHAR}]+)*`, 'gu');
const SEP_RE = new RegExp(`[${SEP}]`, 'gu');

const alternatives = (chunk: string): string[] => {
  const forms = [chunk.replace(SEP_RE, ''), ...chunk.split(SEP_RE)].map(normalize).filter(Boolean);
  return [...new Set(forms)];
};

const tokenize = (text: string): Entry[] => {
  const chunks: { start: number; end: number; raw: string }[] = [];
  for (const m of text.matchAll(CHUNK_RE)) {
    chunks.push({ start: m.index!, end: m.index! + m[0].length, raw: m[0] });
  }

  const entries: Entry[] = [];
  const toEntry = (start: number, end: number, forms: string[]): Entry => ({
    start,
    end,
    variants: forms.map(runVariants),
  });

  for (let i = 0; i < chunks.length; ) {
    // Letras sueltas separadas por espacios ("p u t o"): se juntan si son 3 o más.
    let j = i;
    while (
      j < chunks.length &&
      [...chunks[j].raw].length === 1 &&
      (j === i || /^\s+$/.test(text.slice(chunks[j - 1].end, chunks[j].start)))
    ) {
      j++;
    }
    if (j - i >= 3) {
      const joined = normalize(chunks.slice(i, j).map((c) => c.raw).join(''));
      entries.push(toEntry(chunks[i].start, chunks[j - 1].end, joined ? [joined] : []));
      i = j;
    } else {
      entries.push(toEntry(chunks[i].start, chunks[i].end, alternatives(chunks[i].raw)));
      i++;
    }
  }
  return entries;
};

interface Match {
  label: string;
  start: number;
  end: number;
}

const findMatches = (text: string): Match[] => {
  if (!text) return [];
  const entries = tokenize(text);
  const matches: Match[] = [];
  for (let i = 0; i < entries.length; i++) {
    for (const term of TERMS) {
      const last = i + term.words.length - 1;
      if (last >= entries.length) continue;
      const ok = term.words.every((word, k) =>
        entries[i + k].variants.some((variants) => variants.some((v) => runsMatch(v, word)))
      );
      if (ok) matches.push({ label: term.label, start: entries[i].start, end: entries[last].end });
    }
  }
  return matches;
};

/** Términos de la lista que aparecen en el texto (sin repetidos). */
export const findObjectionableTerms = (text: string): string[] => [
  ...new Set(findMatches(text ?? '').map((m) => m.label)),
];

export const containsObjectionableContent = (text: string): boolean => findMatches(text ?? '').length > 0;

/** Reemplaza con asteriscos las palabras ofensivas (conserva espacios y saltos de línea). */
export const maskObjectionableContent = (text: string): string => {
  if (!text) return text ?? '';
  let result = '';
  const ranges = findMatches(text).sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const { start, end } of ranges) {
    if (end <= cursor) continue;
    const from = Math.max(start, cursor);
    result += text.slice(cursor, from) + text.slice(from, end).replace(/\S/gu, '*');
    cursor = end;
  }
  return result + text.slice(cursor);
};

/** Lanza `ObjectionableContentError` si el texto contiene lenguaje ofensivo. */
export const assertCleanContent = (text: string | null | undefined): void => {
  if (text && containsObjectionableContent(text)) throw new ObjectionableContentError();
};

/**
 * ¿Es el error del trigger de Postgres (20261205000023_content_filter_server.sql)? PostgREST lo devuelve
 * con code 'P0001' y hint 'objectionable_content'.
 */
export const isServerObjectionableContentError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; hint?: unknown; message?: unknown };
  return (
    e.hint === 'objectionable_content' ||
    (e.code === 'P0001' && typeof e.message === 'string' && e.message === OBJECTIONABLE_CONTENT_MESSAGE)
  );
};

/** Convierte el rechazo del servidor en `ObjectionableContentError`; cualquier otro error se devuelve igual. */
export const mapServerContentError = <E>(error: E): E | ObjectionableContentError =>
  isServerObjectionableContentError(error) ? new ObjectionableContentError() : error;
