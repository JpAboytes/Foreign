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
  subscribeToDirectConversations,
} from '../chatService';

const flush = () => new Promise((r) => setTimeout(r, 0));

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
    mock.queue('messages', []);
    mock.channels[0].handler?.();
    await flush();
    expect(cb).not.toHaveBeenCalled();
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
