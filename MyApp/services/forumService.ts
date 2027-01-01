import { supabase } from './supabase/client';
import { excludeBlocked } from './moderationService';
import { track } from './analyticsService';
import { assertCleanContent, mapServerContentError } from '../utils/contentFilter';
import { isAlreadySaved } from '../utils/dbError';

export interface ForumUser {
  id: string;
  name: string;
  photo: string;
}

export interface ForumCategory {
  slug: string;
  name: string;
  /** Nombre de un icono de Ionicons; puede no existir en esta versión de la app. */
  icon: string;
  /** Una inactiva ya no se ofrece, pero sirve para nombrar las preguntas que la usan. */
  isActive: boolean;
}

export interface ForumQuestion {
  id: string;
  title: string;
  category: string;
  /** Solo en el detalle; en la lista el nombre sale de `getCategories`. */
  categoryName?: string;
  timestamp: any;
  user: ForumUser;
  answerCount?: number;
  /** Fragmento de la respuesta que coincide con la búsqueda, si la pregunta no coincide. */
  answerExcerpt?: string;
}

/** Última fila de una página, tal como llegó: `createdAt` trae microsegundos que `Date` perdería. */
export interface ForumCursor {
  rank: number;
  createdAt: string;
  id: string;
}

export interface ForumPage {
  questions: ForumQuestion[];
  /** `null` si ya no hay más. */
  next: ForumCursor | null;
}

export const QUESTION_MAX_LENGTH = 300;
const PAGE_SIZE = 20;

export interface ForumAnswer {
  id: string;
  questionId: string;
  userId: string;
  content: string;
  timestamp: any;
  user: ForumUser;
  likes: number;
  likedByMe: boolean;
  commentCount: number;
}

export interface ForumComment {
  id: string;
  content: string;
  timestamp: any;
  user: ForumUser;
  likes: number;
}

type AuthorRow = { id: string; name: string; photo_url: string | null };

const toForumUser = (author: AuthorRow): ForumUser => ({
  id: author.id,
  name: author.name || 'Usuario sin nombre',
  photo: author.photo_url ?? '',
});

const QUESTION_SELECT =
  'id, title, category, created_at, forum_categories(name), author:profiles!forum_questions_user_id_fkey!inner(id, name, photo_url), forum_answers(count)';

type QuestionRow = {
  id: string;
  title: string;
  category: string;
  created_at: string;
  forum_categories: { name: string } | null;
  author: AuthorRow;
  forum_answers: { count: number }[];
};

const toQuestion = (row: QuestionRow): ForumQuestion => ({
  id: row.id,
  title: row.title,
  category: row.category,
  categoryName: row.forum_categories?.name,
  timestamp: row.created_at,
  user: toForumUser(row.author),
  answerCount: row.forum_answers[0]?.count ?? 0,
});

const ANSWER_SELECT =
  'id, question_id, user_id, content, created_at, author:profiles!forum_answers_user_id_fkey!inner(id, name, photo_url), forum_answer_likes(user_id), forum_answer_comments(count)';

type AnswerRow = {
  id: string;
  question_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: AuthorRow;
  forum_answer_likes: { user_id: string }[];
  forum_answer_comments: { count: number }[];
};

const toAnswer = (row: AnswerRow, currentUserId?: string): ForumAnswer => ({
  id: row.id,
  questionId: row.question_id,
  userId: row.user_id,
  content: row.content,
  timestamp: row.created_at,
  user: toForumUser(row.author),
  likes: row.forum_answer_likes.length,
  likedByMe: !!currentUserId && row.forum_answer_likes.some((like) => like.user_id === currentUserId),
  commentCount: row.forum_answer_comments[0]?.count ?? 0,
});

/** Todas las categorías en su orden, incluidas las inactivas. */
export const getCategories = async (): Promise<ForumCategory[]> => {
  const { data, error } = await supabase
    .from('forum_categories')
    .select('slug, name, icon, is_active')
    .order('position')
    .order('slug');
  if (error) throw error;
  return data.map(({ is_active, ...category }) => ({ ...category, isActive: is_active }));
};

/**
 * Página de preguntas: las recientes o, con `query`, las que coinciden en la pregunta y luego en una respuesta.
 * La base omite lo de personas bloqueadas por quien consulta.
 */
export const searchQuestions = async ({
  query,
  category,
  after,
}: {
  query?: string;
  category?: string | null;
  after?: ForumCursor | null;
}): Promise<ForumPage> => {
  const { data, error } = await supabase.rpc('search_forum', {
    p_query: query || undefined,
    p_category: category ?? undefined,
    // Una de más para saber si queda otra página.
    p_limit: PAGE_SIZE + 1,
    p_after_rank: after?.rank,
    p_after_created_at: after?.createdAt,
    p_after_id: after?.id,
  });
  // Sin el mensaje original: podría repetir lo que la persona buscó y este error se reporta.
  if (error) throw new Error(`search_forum falló (${error.code || 'sin respuesta'})`);
  const rows = data.slice(0, PAGE_SIZE);
  const last = rows[rows.length - 1];
  return {
    questions: rows.map((row) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      timestamp: row.created_at,
      user: toForumUser({ id: row.author_id, name: row.author_name, photo_url: row.author_photo_url }),
      answerCount: row.answer_count,
      answerExcerpt: row.answer_excerpt ?? undefined,
    })),
    next: data.length > PAGE_SIZE ? { rank: last.match_rank, createdAt: last.created_at, id: last.id } : null,
  };
};

// Con `id`, las tres funciones de crear se pueden reintentar sin duplicar: un 23505 es que ya había llegado.
// Crear una nueva pregunta
export const createQuestion = async (
  questionText: string,
  category: string,
  userId: string,
  id?: string
): Promise<string> => {
  assertCleanContent(questionText);
  const { data, error } = await supabase
    .from('forum_questions')
    .insert({ ...(id ? { id } : {}), title: questionText.trim(), category, user_id: userId })
    .select('id')
    .single();
  // El intento anterior no se confirmó, así que el evento se registra ahora.
  if (id && isAlreadySaved(error)) {
    void track('forum_question_created');
    return id;
  }
  if (error) throw mapServerContentError(error);
  void track('forum_question_created');
  return data.id;
};

// Obtener detalle de pregunta
export const getQuestionDetail = async (questionId: string): Promise<ForumQuestion | null> => {
  const { data, error } = await supabase
    .from('forum_questions')
    .select(QUESTION_SELECT)
    .eq('id', questionId)
    .maybeSingle();
  if (error) throw error;
  return data ? toQuestion(data as unknown as QuestionRow) : null;
};

// Respuestas de una pregunta (más recientes primero)
export const getAnswers = async (
  questionId: string,
  currentUserId?: string,
  blockedIds: string[] = []
): Promise<ForumAnswer[]> => {
  const { data, error } = await supabase
    .from('forum_answers')
    .select(ANSWER_SELECT)
    .eq('question_id', questionId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return excludeBlocked(
    (data as unknown as AnswerRow[]).map((row) => toAnswer(row, currentUserId)),
    blockedIds,
    (a) => a.userId
  );
};

// Una respuesta
export const getAnswer = async (answerId: string, currentUserId?: string): Promise<ForumAnswer | null> => {
  const { data, error } = await supabase
    .from('forum_answers')
    .select(ANSWER_SELECT)
    .eq('id', answerId)
    .maybeSingle();
  if (error) throw error;
  return data ? toAnswer(data as unknown as AnswerRow, currentUserId) : null;
};

// Crear una respuesta. La notificación al autor de la pregunta la crea un trigger.
export const createAnswer = async (
  questionId: string,
  answerText: string,
  userId: string,
  id?: string
): Promise<string> => {
  assertCleanContent(answerText);
  const { data, error } = await supabase
    .from('forum_answers')
    .insert({ ...(id ? { id } : {}), question_id: questionId, content: answerText.trim(), user_id: userId })
    .select('id')
    .single();
  if (id && isAlreadySaved(error)) return id;
  if (error) throw mapServerContentError(error);
  return data.id;
};

// Dar o quitar like a una respuesta. La notificación la crea un trigger.
// Si ya lo tenía, un intento anterior sí llegó y solo se perdió la respuesta: quedó como se pidió.
export const toggleAnswerLike = async (answerId: string, userId: string, isLiked: boolean): Promise<void> => {
  const { error } = isLiked
    ? await supabase.from('forum_answer_likes').delete().eq('answer_id', answerId).eq('user_id', userId)
    : await supabase.from('forum_answer_likes').insert({ answer_id: answerId, user_id: userId });
  if (error && !(!isLiked && isAlreadySaved(error))) throw error;
};

// Comentarios de una respuesta (más recientes primero)
export const getAnswerComments = async (answerId: string, blockedIds: string[] = []): Promise<ForumComment[]> => {
  const { data, error } = await supabase
    .from('forum_answer_comments')
    .select('id, content, created_at, author:profiles!forum_answer_comments_user_id_fkey!inner(id, name, photo_url)')
    .eq('answer_id', answerId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const comments = (data as unknown as (Omit<ForumComment, 'user' | 'timestamp' | 'likes'> & { created_at: string; author: AuthorRow })[])
    .map((row) => ({
      id: row.id,
      content: row.content,
      timestamp: row.created_at,
      user: toForumUser(row.author),
      likes: 0,
    }));
  return excludeBlocked(comments, blockedIds, (c) => c.user.id);
};

// Comentar una respuesta. La notificación al autor de la respuesta la crea un trigger.
export const addAnswerComment = async (
  answerId: string,
  content: string,
  userId: string,
  id?: string
): Promise<string> => {
  assertCleanContent(content);
  const { data, error } = await supabase
    .from('forum_answer_comments')
    .insert({ ...(id ? { id } : {}), answer_id: answerId, content: content.trim(), user_id: userId })
    .select('id')
    .single();
  if (id && isAlreadySaved(error)) return id;
  if (error) throw mapServerContentError(error);
  return data.id;
};
