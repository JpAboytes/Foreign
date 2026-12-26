// Fechas sin hora (`AAAA-MM-DD`), como las guarda una columna `date`.

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** Fecha local a `AAAA-MM-DD`. No usa toISOString: en la tarde de México ya sería el día siguiente. */
export const toDateOnly = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** `AAAA-MM-DD` a la medianoche local de ese día. */
export const fromDateOnly = (value: string): Date => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/** «10 de enero». Lleva el año solo si sin él habría duda: ya pasó en otro año o falta casi uno. */
export const formatDateOnly = (value: string, now: Date = new Date()): string => {
  const date = fromDateOnly(value);
  const text = `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
  const ahead = date.getTime() - now.getTime();
  const clear = date.getFullYear() === now.getFullYear() || (ahead > 0 && ahead < 10 * MONTH_MS);
  return clear ? text : `${text} de ${date.getFullYear()}`;
};

/** «1 de enero de 2028» */
export const formatFullDate = (date: Date): string =>
  `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;

const yearMonth = (date: Date): string => toDateOnly(date).slice(0, 7);

/** Este mes y los 11 siguientes; antes va el de una fecha ya guardada, si es anterior. */
export const monthOptions = (value: string | null, now: Date = new Date()): { value: string; label: string }[] => {
  const months = Array.from({ length: 12 }, (_, i) => yearMonth(new Date(now.getFullYear(), now.getMonth() + i, 1)));
  const current = value?.slice(0, 7);
  if (current && !months.includes(current)) months.push(current);
  return months.sort().map((month) => {
    const [year, number] = month.split('-').map(Number);
    return { value: month, label: `${MONTHS[number - 1]} de ${year}` };
  });
};

export const daysInMonth = (month: string): number => {
  const [year, number] = month.split('-').map(Number);
  return new Date(year, number, 0).getDate();
};

/** Cambia el mes y conserva el día si existe en el nuevo; sin fecha previa, hoy o el día 1. */
export const withMonth = (value: string | null, month: string, now: Date = new Date()): string => {
  const day = value ? Number(value.slice(8)) : yearMonth(now) === month ? now.getDate() : 1;
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
};
