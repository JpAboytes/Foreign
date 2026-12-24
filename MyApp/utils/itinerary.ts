import type { Post } from '../services/postService';
import type { Suggestion } from '../services/suggestionService';
import { dayLabel, shortDate } from './chatTime';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
/** Lo que cabe en un renglón del sello. */
const STAMP_TITLE_MAX = 8;

const timeOf = (post: Post): number => new Date(post.createdAt).getTime();

/** «Miércoles 23 de diciembre» */
export const longDate = (ms: number = Date.now()): string => {
  const date = new Date(ms);
  return `${DIAS[date.getDay()]} ${date.getDate()} de ${MESES[date.getMonth()]}`;
};

/** Junta listas de postales sin repetir, de la más nueva a la más vieja. */
export const mergePosts = (...lists: Post[][]): Post[] =>
  [...new Map(lists.flat().map((post) => [post.id, post])).values()].sort((a, b) => timeOf(b) - timeOf(a));

export type DayOfPosts = { key: string; title: string; posts: Post[] };

/** Agrupa por día postales ya ordenadas: «Hoy, 2 postales». */
export const groupByDay = (posts: Post[], now: number = Date.now()): DayOfPosts[] => {
  const days = new Map<string, Post[]>();
  for (const post of posts) {
    const key = new Date(timeOf(post)).toDateString();
    days.set(key, [...(days.get(key) ?? []), post]);
  }
  return [...days].map(([key, dayPosts]) => ({
    key,
    title: `${dayLabel(timeOf(dayPosts[0]), now)}, ${dayPosts.length === 1 ? '1 postal' : `${dayPosts.length} postales`}`,
    posts: dayPosts,
  }));
};

/** Sello con las siglas de la uni y la fecha; si la uni no cabe, solo la fecha. */
export const postStamp = (post: Post): { title: string; detail?: string } => {
  const date = shortDate(timeOf(post));
  const university = post.user?.university;
  return university && university.length <= STAMP_TITLE_MAX ? { title: university, detail: date } : { title: date };
};

/** Título de la parada que presenta a una persona. */
export const suggestionTitle = ({ sameState, sameCampus }: Suggestion): string =>
  sameState ? 'Alguien de tu tierra' : sameCampus ? 'Alguien de tu campus' : 'Alguien con tus gustos';
