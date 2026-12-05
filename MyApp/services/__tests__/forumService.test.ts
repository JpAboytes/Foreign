import { describe, it, expect, beforeEach, jest } from '@jest/globals';

let mockResult: { data: any; error: any } = { data: null, error: null };
const mockCalls: { m: string; a: any[] }[] = [];

jest.mock('../supabase/client', () => {
  const chain: any = {};
  for (const m of ['from', 'select', 'insert', 'delete', 'eq', 'in', 'order', 'limit']) {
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
  getQuestions,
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
    it('getQuestions consulta forum_questions y mapea', async () => {
      mockResult = { data: [qrow('q1', 'u1')], error: null };
      const res = await getQuestions();
      expect(callsOf('from')).toEqual([['forum_questions']]);
      expect(callsOf('order')).toEqual([['created_at', { ascending: false }]]);
      expect(callsOf('limit')).toEqual([[100]]);
      expect(res).toEqual([
        {
          id: 'q1',
          title: 'q-q1',
          timestamp: '2026-11-01',
          user: { id: 'u1', name: 'Ana', photo: 'http://x/a.jpg' },
          answerCount: 3,
        },
      ]);
    });

    it('usa valores por defecto sin conteo, nombre ni foto', async () => {
      mockResult = { data: [qrow('q1', 'u1', { forum_answers: [], author: author('u1', { name: '', photo_url: null }) })], error: null };
      const [q] = await getQuestions();
      expect(q.answerCount).toBe(0);
      expect(q.user).toEqual({ id: 'u1', name: 'Usuario sin nombre', photo: '' });
    });

    it('getQuestions oculta autores bloqueados', async () => {
      mockResult = { data: [qrow('q1', 'u1'), qrow('q2', 'bad')], error: null };
      const res = await getQuestions(['bad']);
      expect(res.map((q) => q.id)).toEqual(['q1']);
    });

    it('getQuestions lanza en error', async () => {
      mockResult = { data: null, error: err };
      await expect(getQuestions()).rejects.toEqual(err);
    });

    it('createQuestion recorta el título, devuelve id y registra analítica sin PII', async () => {
      mockResult = { data: { id: 'new' }, error: null };
      await expect(createQuestion('  ¿Dónde? ', 'u1')).resolves.toBe('new');
      expect(callsOf('from')).toEqual([['forum_questions']]);
      expect(callsOf('insert')).toEqual([[{ title: '¿Dónde?', user_id: 'u1' }]]);
      expect(mockTrack.mock.calls).toEqual([['forum_question_created']]);
    });

    it('createQuestion lanza en error y no registra analítica', async () => {
      mockResult = { data: null, error: err };
      await expect(createQuestion('x', 'u1')).rejects.toEqual(err);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('getQuestionDetail filtra por id y mapea', async () => {
      mockResult = { data: qrow('q1', 'u1'), error: null };
      const q = await getQuestionDetail('q1');
      expect(callsOf('eq')).toEqual([['id', 'q1']]);
      expect(callsOf('maybeSingle')).toHaveLength(1);
      expect(q?.id).toBe('q1');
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

  describe('filtro de contenido', () => {
    beforeEach(() => {
      mockResult = { data: { id: 'new' }, error: null };
    });

    it('createQuestion rechaza texto ofensivo, no inserta ni registra analítica', async () => {
      await expect(createQuestion('¿Dónde hay putas?', 'u1')).rejects.toBeInstanceOf(ObjectionableContentError);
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
      await createQuestion('¿Hay disputa por la renta?', 'u1');
      await createAnswer('q1', 'Revisa tu contrato', 'u1');
      await addAnswerComment('a1', 'Gracias', 'u1');
      expect(callsOf('insert')).toHaveLength(3);
    });
  });
});
