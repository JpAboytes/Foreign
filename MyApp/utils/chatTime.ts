const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** Mensajes seguidos de la misma persona dentro de este lapso comparten una sola hora. */
const GROUP_MS = 5 * 60 * 1000;

const dayStart = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0);

/** «1:20 p.m.» */
export const clockTime = (ms: number): string => {
  const date = new Date(ms);
  const hours = date.getHours();
  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'a.m.' : 'p.m.'}`;
};

/** «23 dic» */
export const shortDate = (ms: number): string => {
  const date = new Date(ms);
  return `${date.getDate()} ${MESES[date.getMonth()]}`;
};

/** «Hoy», «Ayer», «12 dic» o «12 dic 2025» si es de otro año. */
export const dayLabel = (ms: number, now: number = Date.now()): string => {
  const days = Math.round((dayStart(now) - dayStart(ms)) / 86_400_000);
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  const date = new Date(ms);
  const year = date.getFullYear() === new Date(now).getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${shortDate(ms)}${year}`;
};

/** Hora del último mensaje en una lista: «6:30 p.m.» si es de hoy; si no, el día. */
export const listTime = (ms: number, now: number = Date.now()): string =>
  dayStart(ms) === dayStart(now) ? clockTime(ms) : dayLabel(ms, now);

type Timed = { from: string; timestamp: number };

/** El mensaje abre un día nuevo en la conversación. */
export const startsDay = (previous: Timed | undefined, message: Timed): boolean =>
  !previous || dayStart(previous.timestamp) !== dayStart(message.timestamp);

/** El mensaje cierra un grupo: después cambia la persona, el día o pasa un rato. */
export const endsGroup = (message: Timed, next: Timed | undefined): boolean =>
  !next || next.from !== message.from || startsDay(message, next) || next.timestamp - message.timestamp > GROUP_MS;
