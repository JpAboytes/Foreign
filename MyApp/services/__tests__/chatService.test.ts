import { sharedMock as mock } from '../../test-utils/supabaseMock';

jest.mock('../supabase/client', () => ({
  supabase: require('../../test-utils/supabaseMock').sharedMock.client,
}));

import { ObjectionableContentError } from '../../utils/contentFilter';
import {
  startChatSession,
  sendChatMessage,
  markMessagesAsRead,
  getChatMessages,
  getReceivedChatSessions,
  findDirectSession,
  getOrCreateDirectSession,
  subscribeToDirectConversations,
  subscribeToDirectSession,
} from '../chatService';

const flush = () => new Promise((r) => setTimeout(r, 0));

// Hace que la siguiente consulta quede en vuelo hasta llamar a `resolve`.
const defer = () => {
  let resolve!: (res: { data: any; error: any }) => void;
  const promise = new Promise((r) => (resolve = r));
  const builder: any = new Proxy(
    {},
    { get: (_t, prop) => (prop === 'then' ? promise.then.bind(promise) : () => builder) }
  );
  jest.spyOn(mock.client, 'from').mockImplementationOnce(() => builder);
  return resolve;
};

// Captura el callback de estado que recibe `.subscribe()` en el siguiente canal.
const captureStatus = () => {
  const status: { emit?: (s: string) => void } = {};
  const original = mock.client.channel;
  jest.spyOn(mock.client, 'channel').mockImplementationOnce((name: string) => {
    const ch = original(name);
    ch.subscribe = (cb: (s: string) => void) => {
      status.emit = cb;
      return ch;
    };
    return ch;
  });
  return status;
};

const messageRow = (id: string) => ({
  id,
  session_id: 's1',
  sender_id: 'u1',
  text: id,
  is_read: false,
  created_at: '2026-01-01T00:00:00Z',
});

beforeEach(() => {
  mock.calls.length = 0;
  mock.channels.length = 0;
  mock.removeChannel.mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('chatService', () => {
  it('startChatSession crea la sesión y envía el primer mensaje', async () => {
    mock.queue('chat_sessions', null); // no existe
    mock.queue('chat_sessions', { id: 's1' }); // insert
    mock.queue('messages', { id: 'msg1' });
    mock.queue('chat_sessions', null); // update última actividad
    const id = await startChatSession('stu', 'men', 'Hola');
    expect(id).toBe('s1');
    const insert = mock.calls[1].ops.find(([op]) => op === 'insert');
    expect(insert?.[1][0]).toEqual({ student_id: 'stu', mentor_id: 'men', last_message: 'Hola' });
    expect(mock.calls[2].ops.find(([op]) => op === 'insert')?.[1][0]).toEqual({
      session_id: 's1',
      sender_id: 'stu',
      text: 'Hola',
    });
  });

  it('startChatSession reutiliza la sesión existente', async () => {
    mock.queue('chat_sessions', { id: 's9' });
    mock.queue('messages', { id: 'msg1' });
    mock.queue('chat_sessions', null);
    expect(await startChatSession('stu', 'men', 'Otra vez')).toBe('s9');
    expect(mock.calls.filter((c) => c.table === 'chat_sessions' && c.ops.some(([o]) => o === 'insert'))).toHaveLength(0);
  });

  it('sendChatMessage devuelve el id y actualiza last_message', async () => {
    mock.queue('messages', { id: 'm7' });
    mock.queue('chat_sessions', null);
    expect(await sendChatMessage('s1', 'u1', 'hey')).toBe('m7');
    const update = mock.calls[1].ops.find(([op]) => op === 'update');
    expect(update?.[1][0]).toMatchObject({ last_message: 'hey' });
  });

  it('sendChatMessage devuelve el id si el UPDATE de la sesión devuelve error', async () => {
    mock.queue('messages', { id: 'm8' });
    mock.queue('chat_sessions', null, { message: 'boom' });
    await expect(sendChatMessage('s1', 'u1', 'hey')).resolves.toBe('m8');
    expect(console.error).toHaveBeenCalled();
  });

  it('sendChatMessage devuelve el id si el UPDATE de la sesión lanza excepción', async () => {
    mock.queue('messages', { id: 'm9' });
    const from = mock.client.from;
    const spy = jest.spyOn(mock.client, 'from').mockImplementation((table: string) => {
      if (table === 'chat_sessions') throw new TypeError('Network request failed');
      return from(table);
    });
    try {
      await expect(sendChatMessage('s1', 'u1', 'hey')).resolves.toBe('m9');
      expect(console.error).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('sendChatMessage lanza si falla el INSERT y no actualiza la sesión', async () => {
    mock.queue('messages', null, { message: 'boom' });
    await expect(sendChatMessage('s1', 'u1', 'hey')).rejects.toBeTruthy();
    expect(mock.calls.map((c) => c.table)).toEqual(['messages']);
  });

  it('sendChatMessage con id: si ese mensaje ya había llegado lo da por enviado', async () => {
    mock.queue('messages', null, { code: '23505' });
    await expect(sendChatMessage('s1', 'u1', 'hey', 'm1')).resolves.toBe('m1');
    expect(mock.calls[0].ops.find(([op]) => op === 'insert')?.[1][0]).toEqual({
      id: 'm1', session_id: 's1', sender_id: 'u1', text: 'hey',
    });
    mock.queue('messages', null, { code: '42501' });
    await expect(sendChatMessage('s1', 'u1', 'hey', 'm1')).rejects.toMatchObject({ code: '42501' });
  });

  it('markMessagesAsRead solo marca los mensajes de la otra persona', async () => {
    mock.queue('messages', null);
    await markMessagesAsRead('s1', 'u1');
    const ops = mock.calls[0].ops;
    expect(ops).toContainEqual(['update', [{ is_read: true }]]);
    expect(ops).toContainEqual(['neq', ['sender_id', 'u1']]);
  });

  it('getChatMessages entrega mensajes, recarga con realtime y cierra el canal', async () => {
    const cb = jest.fn();
    mock.queue('messages', [
      { id: 'a', session_id: 's1', sender_id: 'u1', text: 'hi', is_read: false, created_at: '2026-01-01T00:00:00Z' },
    ]);
    const unsubscribe = getChatMessages('s1', cb);
    await flush();
    expect(cb).toHaveBeenCalledWith([
      { id: 'a', senderId: 'u1', text: 'hi', timestamp: '2026-01-01T00:00:00Z', isRead: false },
    ]);
    expect(mock.channels[0].subscribed).toBe(true);
    expect(mock.channels[0].filter).toMatchObject({ table: 'messages', filter: 'session_id=eq.s1' });

    mock.queue('messages', []);
    mock.channels[0].handler?.();
    await flush();
    expect(cb).toHaveBeenLastCalledWith([]);

    unsubscribe();
    expect(mock.removeChannel).toHaveBeenCalledWith(mock.channels[0]);
    // tras cancelar, un evento tardío ya no llama al callback
    cb.mockClear();
    const queries = mock.calls.length;
    mock.channels[0].handler?.();
    await flush();
    expect(cb).not.toHaveBeenCalled();
    expect(mock.calls).toHaveLength(queries);
  });

  it('getChatMessages trae los 50 más recientes, o los que se pidan', async () => {
    mock.queue('messages', []);
    getChatMessages('s1', jest.fn())();
    await flush();
    mock.queue('messages', []);
    getChatMessages('s1', jest.fn(), undefined, 100)();
    await flush();
    expect(mock.calls.map((c) => c.ops.find(([op]) => op === 'limit')?.[1][0])).toEqual([50, 100]);
  });

  it('getReceivedChatSessions mapea sesiones con no leídos y estudiante', async () => {
    const cb = jest.fn();
    mock.queue('chat_sessions', [
      {
        id: 's1',
        mentor_id: 'men',
        student_id: 'stu',
        last_message: 'Hola',
        last_message_at: '2026-01-01T00:00:00Z',
        student: { id: 'stu', name: 'Luis', photo_url: null },
        unread: [{ count: 2 }],
      },
    ]);
    const unsubscribe = getReceivedChatSessions('men', cb);
    await flush();
    expect(cb).toHaveBeenCalledWith([
      expect.objectContaining({ id: 's1', unreadCount: 2, student: { id: 'stu', name: 'Luis', photo: '' } }),
    ]);
    unsubscribe();
    expect(mock.removeChannel).toHaveBeenCalledTimes(1);
  });

  it('getReceivedChatSessions avisa por onError si la carga falla y no tras cancelar', async () => {
    const cb = jest.fn();
    const onError = jest.fn();
    mock.queue('chat_sessions', null, { message: 'boom' });
    const unsubscribe = getReceivedChatSessions('men', cb, onError);
    await flush();
    expect(cb).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('findDirectSession devuelve null si no hay sesión', async () => {
    mock.queue('chat_sessions', null);
    expect(await findDirectSession('a', 'b')).toBeNull();
  });

  it('findDirectSession elige la sesión más reciente', async () => {
    mock.queue('chat_sessions', { id: 's2' });
    expect(await findDirectSession('a', 'b')).toBe('s2');
    expect(mock.calls[0].ops).toContainEqual(['order', ['last_message_at', { ascending: false }]]);
  });

  it('getOrCreateDirectSession usa la conversación que acaba de crear otro mensaje', async () => {
    mock.queue('chat_sessions', null); // aún no existe
    mock.queue('chat_sessions', null, { code: '23505' }); // el otro mensaje la creó primero
    mock.queue('chat_sessions', { id: 's1' });
    expect(await getOrCreateDirectSession('a', 'b')).toBe('s1');
  });

  it('getOrCreateDirectSession lanza los demás errores sin volver a buscar', async () => {
    mock.queue('chat_sessions', null);
    mock.queue('chat_sessions', null, { code: '42501' }); // hay un bloqueo
    await expect(getOrCreateDirectSession('a', 'b')).rejects.toEqual({ code: '42501' });
    expect(mock.calls).toHaveLength(2);
  });

  it('subscribeToDirectSession avisa cuando la otra persona abre la conversación, y cierra el canal una sola vez', async () => {
    const cb = jest.fn();
    mock.queue('chat_sessions', null);
    const unsubscribe = subscribeToDirectSession('a', 'b', cb);
    await flush();
    expect(cb).toHaveBeenLastCalledWith(null);
    expect(mock.channels[0].filter).toMatchObject({ table: 'messages' });
    // Sin filtro: todavía no hay sesión por la cual filtrar; la RLS solo entrega mis chats.
    expect(mock.channels[0].filter.filter).toBeUndefined();

    mock.queue('chat_sessions', { id: 's1' });
    mock.channels[0].handler?.();
    await flush();
    expect(cb).toHaveBeenLastCalledWith('s1');

    unsubscribe();
    unsubscribe();
    expect(mock.removeChannel).toHaveBeenCalledTimes(1);
  });
});

describe('chatService: filtro de contenido', () => {
  const inserts = () => mock.calls.filter((c) => c.ops.some(([o]) => o === 'insert'));

  it('sendChatMessage rechaza texto ofensivo y no inserta ni actualiza', async () => {
    await expect(sendChatMessage('s1', 'u1', 'vete a la verga')).rejects.toBeInstanceOf(ObjectionableContentError);
    expect(mock.calls).toHaveLength(0);
  });

  it('startChatSession rechaza el primer mensaje ofensivo antes de crear la sesión', async () => {
    await expect(startChatSession('stu', 'men', 'hijo de puta')).rejects.toThrow(
      'Tu texto contiene lenguaje ofensivo. Edítalo antes de publicarlo.'
    );
    expect(mock.calls).toHaveLength(0);
  });

  it('sendChatMessage envía texto limpio', async () => {
    mock.queue('messages', { id: 'm1' });
    mock.queue('chat_sessions', null);
    await expect(sendChatMessage('s1', 'u1', 'Nos vemos en la computadora')).resolves.toBe('m1');
    expect(inserts()).toHaveLength(1);
  });
});

describe('chatService: conversaciones directas', () => {
  const friendship = (other: string) => ({ requester_id: 'yo', addressee_id: other });
  const profile = (id: string) => ({ id, name: `U ${id}`, photo_url: null });
  const session = (id: string, mentor: string, student: string, lastMessage: string, at: string, unread = 0) => ({
    id,
    mentor_id: mentor,
    student_id: student,
    last_message: lastMessage,
    last_message_at: at,
    unread: [{ count: unread }],
  });

  const load = async () => {
    const cb = jest.fn();
    const onError = jest.fn();
    const unsubscribe = subscribeToDirectConversations('yo', cb, onError);
    await flush();
    unsubscribe();
    return { cb, onError };
  };
  const requestedIds = () => mock.calls.find((c) => c.table === 'profiles')?.ops.find(([op]) => op === 'in')?.[1][1];

  it('incluye a un no-amigo con mensajes', async () => {
    mock.queue('friendships', []);
    mock.queue('chat_sessions', [session('s1', 'men', 'yo', 'Hola', '2026-01-01T00:00:00Z', 2)]);
    mock.queue('profiles', [profile('men')]);
    const { cb } = await load();
    expect(requestedIds()).toEqual(['men']);
    expect(cb).toHaveBeenCalledWith([
      {
        id: 'men',
        name: 'U men',
        photoURL: '',
        sessionId: 's1',
        lastMessage: 'Hola',
        timestamp: Date.parse('2026-01-01T00:00:00Z'),
        unreadCount: 2,
      },
    ]);
  });

  it('omite a un no-amigo con la sesión vacía', async () => {
    mock.queue('friendships', []);
    mock.queue('chat_sessions', [session('s1', 'men', 'yo', '', '2026-01-01T00:00:00Z')]);
    const { cb } = await load();
    expect(cb).toHaveBeenCalledWith([]);
    expect(requestedIds()).toBeUndefined();
  });

  it('incluye a un no-amigo con no leídos aunque last_message aún no se actualice', async () => {
    mock.queue('friendships', []);
    mock.queue('chat_sessions', [session('s1', 'yo', 'est', '', '2026-01-01T00:00:00Z', 1)]);
    mock.queue('profiles', [profile('est')]);
    const { cb } = await load();
    expect(cb).toHaveBeenCalledWith([expect.objectContaining({ id: 'est', sessionId: 's1', unreadCount: 1 })]);
  });

  it('incluye a un amigo sin sesión', async () => {
    mock.queue('friendships', [friendship('ami')]);
    mock.queue('chat_sessions', []);
    mock.queue('profiles', [profile('ami')]);
    const { cb } = await load();
    expect(cb).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'ami', sessionId: undefined, lastMessage: '', timestamp: 0, unreadCount: 0 }),
    ]);
  });

  it('muestra una sola vez a un amigo con dos sesiones, con la más reciente con mensajes', async () => {
    mock.queue('friendships', [friendship('ami')]);
    mock.queue('chat_sessions', [
      session('vieja', 'ami', 'yo', 'Antes', '2026-01-01T00:00:00Z'),
      session('nueva', 'yo', 'ami', 'Después', '2026-02-01T00:00:00Z'),
    ]);
    mock.queue('profiles', [profile('ami')]);
    const { cb } = await load();
    expect(requestedIds()).toEqual(['ami']);
    expect(cb).toHaveBeenCalledWith([expect.objectContaining({ sessionId: 'nueva', lastMessage: 'Después' })]);
  });

  it('devuelve [] sin amigos ni sesiones', async () => {
    mock.queue('friendships', []);
    mock.queue('chat_sessions', []);
    const { cb, onError } = await load();
    expect(cb).toHaveBeenCalledWith([]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('llama onError si falla la carga de sesiones', async () => {
    mock.queue('friendships', []);
    mock.queue('chat_sessions', null, { message: 'boom' });
    const { cb, onError } = await load();
    expect(cb).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('chatService: cargas simultáneas y reconexión', () => {
  const start = () => {
    const cb = jest.fn();
    const onError = jest.fn();
    const first = defer();
    const unsubscribe = getChatMessages('s1', cb, onError);
    const second = defer();
    mock.channels[0].handler?.();
    return { cb, onError, first, second, unsubscribe };
  };
  const ids = (cb: jest.Mock) => cb.mock.calls.map(([list]: any) => list[0]?.id);
  const ok = (id: string) => ({ data: [messageRow(id)], error: null });
  const fail = { data: null, error: { message: 'boom' } };

  it('una respuesta vieja que llega tarde no pisa a la nueva', async () => {
    const { cb, first, second, unsubscribe } = start();
    second(ok('nueva'));
    await flush();
    first(ok('vieja'));
    await flush();
    expect(ids(cb)).toEqual(['nueva']);
    unsubscribe();
  });

  it('en orden, aplica cada respuesta aunque haya otra en vuelo', async () => {
    const { cb, first, second, unsubscribe } = start();
    first(ok('vieja'));
    await flush();
    expect(ids(cb)).toEqual(['vieja']);
    second(ok('nueva'));
    await flush();
    expect(ids(cb)).toEqual(['vieja', 'nueva']);
    unsubscribe();
  });

  it('no muestra el error de una petición que ya no es la última', async () => {
    const { cb, onError, first, second, unsubscribe } = start();
    first(fail);
    await flush();
    expect(onError).not.toHaveBeenCalled();
    second(ok('nueva'));
    await flush();
    expect(ids(cb)).toEqual(['nueva']);
    unsubscribe();
  });

  it('si la última falla, muestra el error y aún aplica la anterior', async () => {
    const { cb, onError, first, second, unsubscribe } = start();
    second(fail);
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    first(ok('vieja'));
    await flush();
    expect(ids(cb)).toEqual(['vieja']);
    unsubscribe();
  });

  it('recarga en cada SUBSCRIBED y no hace nada tras la limpieza', async () => {
    const status = captureStatus();
    const cb = jest.fn();
    mock.queue('messages', []);
    const unsubscribe = getChatMessages('s1', cb);
    await flush();

    for (const id of ['union', 'reunion']) {
      mock.queue('messages', [messageRow(id)]);
      status.emit?.('SUBSCRIBED');
      await flush();
      expect(cb).toHaveBeenLastCalledWith([expect.objectContaining({ id })]);
    }

    status.emit?.('CHANNEL_ERROR');
    status.emit?.('TIMED_OUT');
    status.emit?.('CLOSED');
    expect(mock.calls).toHaveLength(3);

    unsubscribe();
    status.emit?.('SUBSCRIBED');
    await flush();
    expect(mock.calls).toHaveLength(3);
    expect(cb).toHaveBeenCalledTimes(3);
  });
});
