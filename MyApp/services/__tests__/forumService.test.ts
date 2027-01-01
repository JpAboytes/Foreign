import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any } = { data: null, error: null };
const mockCalls: { m: string; a: any[] }[] = [];

jest.mock('../supabase/client', () => {
  const chain: any = {};
  for (const m of ['from', 'rpc', 'select', 'insert', 'delete', 'eq', 'in', 'order', 'limit']) {
    chain[m] = (...a: any[]) => {
      mockCalls.push({ m, a });
      return chain;
    };
  }
  chain.single = (...a: any[]) => {
    mockCalls.push({ m: 'single', a });
    return Promise.resolve(mockResult);
  };
  chain.maybeSingle = (...a: any[]) => {
    mockCalls.push({ m: 'maybeSingle', a });
    return Promise.resolve(mockResult);
  };
  chain.then = (res: any, rej: any) => Promise.resolve(mockResult).then(res, rej);
  return { supabase: chain };
});

const callsOf = (m: string) => mockCalls.filter((c) => c.m === m).map((c) => c.a);
const mockTrack = jest.fn<(...a: any[]) => Promise<void>>();
jest.mock('../analyticsService', () => ({ track: (...a: any[]) => mockTrack(...a) }));

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  getCategories,
  searchQuestions,
  createQuestion,
  getQuestionDetail,
  getAnswers,
  getAnswer,
  createAnswer,
  toggleAnswerLike,
  getAnswerComments,
  addAnswerComment,
} from '../forumService';

const author = (id: string, over: any = {}) => ({ id, name: 'Ana', photo_url: 'http://x/a.jpg', ...over });
const qrow = (id: string, uid: string, over: any = {}) => ({
  id,
  title: `q-${id}`,
  category: 'salud',
  forum_categories: { name: 'Salud' },
  created_at: '2026-11-01',
  author: author(uid),
  forum_answers: [{ count: 3 }],
  ...over,
});
const arow = (id: string, uid: string, over: any = {}) => ({
  id,
  question_id: 'q1',
  user_id: uid,
  content: `a-${id}`,
  created_at: '2026-11-02',
  author: author(uid),
  forum_answer_likes: [{ user_id: 'x' }, { user_id: 'me' }],
  forum_answer_comments: [{ count: 4 }],
  ...over,
});
const err = { message: 'boom' };

describe('forumService', () => {
  beforeEach(() => {
    mockResult = { data: null, error: null };
    mockCalls.length = 0;
    mockTrack.mockReset();
  });

  describe('preguntas', () => {
    const found = (id: string, over: any = {}) => ({
      id,
      title: `q-${id}`,
      category: 'salud',
      created_at: '2026-11-01T10:00:00.123456+00:00',
      author_id: 'u1',
      author_name: 'Ana',
      author_photo_url: null,
      answer_count: 3,
      match_rank: 0,
      answer_excerpt: null,
      ...over,
    });

    it('getCategories las trae en orden, también las inactivas', async () => {
      mockResult = { data: [{ slug: 'salud', name: 'Salud', icon: 'medkit-outline', is_active: false }], error: null };
      await expect(getCategories()).resolves.toEqual([
        { slug: 'salud', name: 'Salud', icon: 'medkit-outline', isActive: false },
      ]);
      expect(callsOf('from')).toEqual([['forum_categories']]);
      expect(callsOf('order')).toEqual([['position'], ['slug']]);
    });

    it('searchQuestions manda búsqueda y categoría, y mapea el fragmento', async () => {
      mockResult = { data: [found('q1', { match_rank: 1, answer_excerpt: '… el médico' })], error: null };
      const page = await searchQuestions({ query: 'medico', category: 'salud' });
      expect(callsOf('rpc')).toEqual([
        ['search_forum', expect.objectContaining({ p_query: 'medico', p_category: 'salud', p_limit: 21, p_after_id: undefined })],
      ]);
      expect(page).toEqual({
        questions: [
          {
            id: 'q1',
            title: 'q-q1',
            category: 'salud',
            timestamp: '2026-11-01T10:00:00.123456+00:00',
            user: { id: 'u1', name: 'Ana', photo: '' },
            answerCount: 3,
            answerExcerpt: '… el médico',
          },
        ],
        next: null,
      });
    });

    it('si hay otra página, se pide desde la última fila que se muestra, sin tocar su fecha', async () => {
      const rows = Array.from({ length: 21 }, (_, i) => found(`q${i}`, { match_rank: i > 10 ? 1 : 0 }));
      mockResult = { data: rows, error: null };
      const { questions, next } = await searchQuestions({});
      expect(questions).toHaveLength(20);
      expect(next).toEqual({ rank: 1, createdAt: '2026-11-01T10:00:00.123456+00:00', id: 'q19' });
      await searchQuestions({ after: next });
      expect(callsOf('rpc')[1][1]).toMatchObject({
        p_after_rank: 1,
        p_after_created_at: '2026-11-01T10:00:00.123456+00:00',
        p_after_id: 'q19',
      });
      mockResult = { data: rows.slice(0, 20), error: null };
      expect((await searchQuestions({})).next).toBeNull();
    });

    it('el error de búsqueda no repite el texto buscado', async () => {
      mockResult = { data: null, error: { code: '57014', message: 'falló «mi secreto»' } };
      await expect(searchQuestions({ query: 'mi secreto' })).rejects.toThrow(/^search_forum falló \(57014\)$/);
    });

    it('usa valores por defecto sin conteo, nombre ni foto', async () => {
      mockResult = { data: qrow('q1', 'u1', { forum_answers: [], author: author('u1', { name: '', photo_url: null }) }), error: null };
      const q = await getQuestionDetail('q1');
      expect(q?.answerCount).toBe(0);
      expect(q?.user).toEqual({ id: 'u1', name: 'Usuario sin nombre', photo: '' });
    });

    it('createQuestion recorta el título, devuelve id y registra analítica sin PII', async () => {
      mockResult = { data: { id: 'new' }, error: null };
      await expect(createQuestion('  ¿Dónde? ', 'salud', 'u1')).resolves.toBe('new');
      expect(callsOf('from')).toEqual([['forum_questions']]);
      expect(callsOf('insert')).toEqual([[{ title: '¿Dónde?', category: 'salud', user_id: 'u1' }]]);
      expect(mockTrack.mock.calls).toEqual([['forum_question_created']]);
    });

    it('createQuestion lanza en error y no registra analítica', async () => {
      mockResult = { data: null, error: err };
      await expect(createQuestion('x', 'salud', 'u1')).rejects.toEqual(err);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('getQuestionDetail filtra por id y mapea', async () => {
      mockResult = { data: qrow('q1', 'u1'), error: null };
      const q = await getQuestionDetail('q1');
      expect(callsOf('eq')).toEqual([['id', 'q1']]);
      expect(callsOf('maybeSingle')).toHaveLength(1);
      expect(q?.id).toBe('q1');
      expect(q?.categoryName).toBe('Salud');
    });

    it('getQuestionDetail devuelve null si no existe', async () => {
      mockResult = { data: null, error: null };
      await expect(getQuestionDetail('nope')).resolves.toBeNull();
    });

    it('getQuestionDetail lanza en error', async () => {
      mockResult = { data: null, error: err };
      await expect(getQuestionDetail('q1')).rejects.toEqual(err);
    });
  });

  describe('respuestas', () => {
    it('getAnswers filtra por pregunta y calcula likes y likedByMe', async () => {
      mockResult = { data: [arow('a1', 'u1')], error: null };
      const res = await getAnswers('q1', 'me');
      expect(callsOf('from')).toEqual([['forum_answers']]);
      expect(callsOf('eq')).toEqual([['question_id', 'q1']]);
      expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
      expect(res).toEqual([
        {
          id: 'a1',
          questionId: 'q1',
          userId: 'u1',
          content: 'a-a1',
          timestamp: '2026-11-02',
          user: { id: 'u1', name: 'Ana', photo: 'http://x/a.jpg' },
          likes: 2,
          likedByMe: true,
          commentCount: 4,
        },
      ]);
    });

    it('likedByMe es false sin usuario actual o sin like propio', async () => {
      mockResult = { data: [arow('a1', 'u1', { forum_answer_comments: [] })], error: null };
      expect((await getAnswers('q1'))[0].likedByMe).toBe(false);
      expect((await getAnswers('q1', 'otro'))[0]).toMatchObject({ likedByMe: false, commentCount: 0 });
    });

    it('getAnswers oculta autores bloqueados (por userId)', async () => {
      mockResult = { data: [arow('a1', 'u1'), arow('a2', 'bad')], error: null };
      const res = await getAnswers('q1', 'me', ['bad']);
      expect(res.map((a) => a.id)).toEqual(['a1']);
    });

    it('getAnswers lanza en error', async () => {
      mockResult = { data: null, error: err };
      await expect(getAnswers('q1')).rejects.toEqual(err);
    });

    it('getAnswer filtra por id y mapea', async () => {
      mockResult = { data: arow('a1', 'u1'), error: null };
      const a = await getAnswer('a1', 'me');
      expect(callsOf('eq')).toEqual([['id', 'a1']]);
      expect(a).toMatchObject({ id: 'a1', likedByMe: true });
    });

    it('getAnswer devuelve null si no existe y lanza en error', async () => {
      await expect(getAnswer('nope')).resolves.toBeNull();
      mockResult = { data: null, error: err };
      await expect(getAnswer('a1')).rejects.toEqual(err);
    });

    it('createAnswer inserta con texto recortado y devuelve id', async () => {
      mockResult = { data: { id: 'new' }, error: null };
      await expect(createAnswer('q1', ' hola ', 'u1')).resolves.toBe('new');
      expect(callsOf('from')).toEqual([['forum_answers']]);
      expect(callsOf('insert')).toEqual([[{ question_id: 'q1', content: 'hola', user_id: 'u1' }]]);
    });

    it('createAnswer lanza en error', async () => {
      mockResult = { data: null, error: err };
      await expect(createAnswer('q1', 'x', 'u1')).rejects.toEqual(err);
    });

    it('toggleAnswerLike inserta cuando no hay like', async () => {
      await toggleAnswerLike('a1', 'u1', false);
      expect(callsOf('from')).toEqual([['forum_answer_likes']]);
      expect(callsOf('insert')).toEqual([[{ answer_id: 'a1', user_id: 'u1' }]]);
      expect(callsOf('delete')).toHaveLength(0);
    });

    it('toggleAnswerLike borra cuando ya hay like', async () => {
      await toggleAnswerLike('a1', 'u1', true);
      expect(callsOf('delete')).toHaveLength(1);
      expect(callsOf('eq')).toEqual([['answer_id', 'a1'], ['user_id', 'u1']]);
      expect(callsOf('insert')).toHaveLength(0);
    });

    it('toggleAnswerLike: si el like ya había llegado en un intento anterior, no es un error', async () => {
      mockResult = { data: null, error: { code: '23505', message: 'duplicate key' } };
      await expect(toggleAnswerLike('a1', 'u1', false)).resolves.toBeUndefined();
    });

    it.each([true, false])('toggleAnswerLike lanza en error (isLiked=%s)', async (liked) => {
      mockResult = { data: null, error: err };
      await expect(toggleAnswerLike('a1', 'u1', liked)).rejects.toEqual(err);
    });
  });

  describe('comentarios de respuestas', () => {
    it('getAnswerComments filtra por respuesta y mapea con likes 0', async () => {
      mockResult = {
        data: [{ id: 'c1', content: 'hey', created_at: '2026-11-03', author: author('u1') }],
        error: null,
      };
      const res = await getAnswerComments('a1');
      expect(callsOf('from')).toEqual([['forum_answer_comments']]);
      expect(callsOf('eq')).toEqual([['answer_id', 'a1']]);
      expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
      expect(res).toEqual([
        { id: 'c1', content: 'hey', timestamp: '2026-11-03', user: { id: 'u1', name: 'Ana', photo: 'http://x/a.jpg' }, likes: 0 },
      ]);
    });

    it('getAnswerComments oculta bloqueados y lanza en error', async () => {
      mockResult = {
        data: [
          { id: 'c1', content: 'a', created_at: 't', author: author('u1') },
          { id: 'c2', content: 'b', created_at: 't', author: author('bad') },
        ],
        error: null,
      };
      expect((await getAnswerComments('a1', ['bad'])).map((c) => c.id)).toEqual(['c1']);
      mockResult = { data: null, error: err };
      await expect(getAnswerComments('a1')).rejects.toEqual(err);
    });

    it('addAnswerComment inserta con texto recortado y devuelve id', async () => {
      mockResult = { data: { id: 'new' }, error: null };
      await expect(addAnswerComment('a1', ' hola ', 'u1')).resolves.toBe('new');
      expect(callsOf('insert')).toEqual([[{ answer_id: 'a1', content: 'hola', user_id: 'u1' }]]);
    });

    it('addAnswerComment lanza en error', async () => {
      mockResult = { data: null, error: err };
      await expect(addAnswerComment('a1', 'x', 'u1')).rejects.toEqual(err);
    });
  });

  describe.each([
    ['createQuestion', (id?: string) => createQuestion('hola', 'salud', 'u1', id), { title: 'hola', category: 'salud', user_id: 'u1' }],
    ['createAnswer', (id?: string) => createAnswer('q1', 'hola', 'u1', id), { question_id: 'q1', content: 'hola', user_id: 'u1' }],
    ['addAnswerComment', (id?: string) => addAnswerComment('a1', 'hola', 'u1', id), { answer_id: 'a1', content: 'hola', user_id: 'u1' }],
  ])('reintentos de %s', (name, create, row) => {
    const events = name === 'createQuestion' ? [['forum_question_created']] : [];

    it('manda el id que recibe', async () => {
      mockResult = { data: { id: 'mio' }, error: null };
      await expect(create('mio')).resolves.toBe('mio');
      expect(callsOf('insert')).toEqual([[{ id: 'mio', ...row }]]);
      expect(mockTrack.mock.calls).toEqual(events);
    });

    it('con id, un 23505 es que ya se había guardado', async () => {
      mockResult = { data: null, error: { code: '23505' } };
      await expect(create('mio')).resolves.toBe('mio');
      expect(mockTrack.mock.calls).toEqual(events);
    });

    it('sin id, o con otro error, sigue siendo error', async () => {
      mockResult = { data: null, error: { code: '23505' } };
      await expect(create()).rejects.toEqual({ code: '23505' });
      mockResult = { data: null, error: { code: '42501' } };
      await expect(create('mio')).rejects.toEqual({ code: '42501' });
      expect(mockTrack).not.toHaveBeenCalled();
    });
  });

  describe('filtro de contenido', () => {
    beforeEach(() => {
      mockResult = { data: { id: 'new' }, error: null };
    });

    it('createQuestion rechaza texto ofensivo, no inserta ni registra analítica', async () => {
      await expect(createQuestion('¿Dónde hay putas?', 'social', 'u1')).rejects.toBeInstanceOf(ObjectionableContentError);
      expect(callsOf('insert')).toHaveLength(0);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('createAnswer rechaza texto ofensivo y no inserta', async () => {
      await expect(createAnswer('q1', 'eres un imbécil', 'u1')).rejects.toBeInstanceOf(ObjectionableContentError);
      expect(callsOf('insert')).toHaveLength(0);
    });

    it('addAnswerComment rechaza texto ofensivo y no inserta', async () => {
      await expect(addAnswerComment('a1', 'te voy a matar', 'u1')).rejects.toThrow(
        'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
      );
      expect(callsOf('insert')).toHaveLength(0);
    });

    it('con texto limpio las tres funciones insertan', async () => {
      await createQuestion('¿Hay disputa por la renta?', 'vivienda', 'u1');
      await createAnswer('q1', 'Revisa tu contrato', 'u1');
      await addAnswerComment('a1', 'Gracias', 'u1');
      expect(callsOf('insert')).toHaveLength(3);
    });
  });
});
