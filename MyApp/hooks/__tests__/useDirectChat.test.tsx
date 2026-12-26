import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFind: any = jest.fn();
const mockSubscribe: any = jest.fn();
const mockStop = jest.fn();
let mockNewMessage: () => Promise<void>;
jest.mock('../../services/chatService', () => ({
  MESSAGES_PAGE: 50,
  // Como liveQuery: busca al suscribirse y otra vez con cada mensaje nuevo.
  subscribeToDirectSession: (userId: string, friendId: string, ok: any, onError: any) => {
    let active = true;
    const run = () =>
      mockFind(userId, friendId).then(
        (id: any) => active && ok(id),
        (e: any) => active && onError(e)
      );
    mockNewMessage = run;
    run();
    return () => {
      active = false;
      mockStop();
    };
  },
  subscribeToChatMessages: (...a: any[]) => mockSubscribe(...a),
}));

import { useDirectChat } from '../useDirectChat';

function mount(userId: string | null = 'u1') {
  const ref: { current: ReturnType<typeof useDirectChat> | null } = { current: null };
  function Harness() {
    ref.current = useDirectChat(userId, 'f1');
    return null;
  }
  act(() => {
    TestRenderer.create(<Harness />);
  });
  const done = act(async () => {});
  return { ref, done };
}

describe('useDirectChat', () => {
  beforeEach(() => {
    mockFind.mockReset();
    mockSubscribe.mockReset();
    mockStop.mockReset();
  });

  it('pasa de loading a mensajes', async () => {
    mockFind.mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, ok: any) => {
      ok([{ id: 'm1', from: 'f1', text: 'hola', timestamp: 1 }]);
      return jest.fn();
    });
    const { ref, done } = mount();
    expect(ref.current!.loading).toBe(true);
    await done;
    expect(mockSubscribe).toHaveBeenCalledWith('s1', expect.any(Function), expect.any(Function), 50);
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.messages).toHaveLength(1);
  });

  it('sin conversación previa deja de cargar con la lista vacía y sin suscribirse', async () => {
    mockFind.mockResolvedValue(null);
    const { ref, done } = mount();
    await done;
    expect(mockSubscribe).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.messages).toEqual([]);
  });

  it('sin conversación previa, muestra el primer mensaje que manda la otra persona', async () => {
    mockFind.mockResolvedValueOnce(null).mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, ok: any) => {
      ok([{ id: 'm1', from: 'f1', text: 'hola', timestamp: 1 }]);
      return jest.fn();
    });
    const { ref, done } = mount();
    await done;
    expect(ref.current!.messages).toEqual([]);
    expect(mockStop).not.toHaveBeenCalled();

    await act(async () => { await mockNewMessage(); });
    expect(ref.current!.sessionId).toBe('s1');
    expect(ref.current!.messages).toHaveLength(1);
    // Ya con la conversación no hace falta seguir buscándola.
    expect(mockStop).toHaveBeenCalled();
  });

  it('una búsqueda que falla tarde no afecta la conversación que creó la pantalla', async () => {
    let fail!: (e: Error) => void;
    mockFind.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
    mockSubscribe.mockReturnValue(jest.fn());
    const { ref, done } = mount();
    await done;
    await act(async () => ref.current!.setSessionId('s9'));
    expect(mockStop).toHaveBeenCalled();
    await act(async () => fail(new Error('sin red')));
    expect(ref.current!.sessionId).toBe('s9');
    expect(ref.current!.error).toBeNull();
  });

  it('error al buscar la conversación en es-MX y reload se recupera', async () => {
    mockFind.mockRejectedValueOnce(new Error('boom'));
    const { ref, done } = mount();
    await done;
    expect(ref.current!.loading).toBe(false);
    expect(ref.current!.error).toBe('No pudimos cargar la conversación.');

    mockFind.mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, ok: any) => {
      ok([{ id: 'm1', from: 'f1', text: 'hola', timestamp: 1 }]);
      return jest.fn();
    });
    await act(async () => {
      ref.current!.reload();
    });
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.messages).toHaveLength(1);
  });

  it('error de la suscripción y reload cierra el canal anterior y se resuscribe', async () => {
    const unsubscribe = jest.fn();
    mockFind.mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, _ok: any, onError: any) => {
      onError(new Error('boom'));
      return unsubscribe;
    });
    const { ref, done } = mount();
    await done;
    expect(ref.current!.error).toBe('No pudimos cargar los mensajes.');
    expect(ref.current!.loading).toBe(false);

    mockSubscribe.mockImplementation((_id: any, ok: any) => {
      ok([]);
      return unsubscribe;
    });
    await act(async () => {
      ref.current!.reload();
    });
    expect(unsubscribe).toHaveBeenCalled();
    expect(ref.current!.error).toBeNull();
    expect(ref.current!.loading).toBe(false);
  });

  it('loadOlder pide 50 mensajes más, y ya no pide cuando están todos', async () => {
    const all = Array.from({ length: 70 }, (_, i) => ({ id: `m${i}`, from: 'f1', text: `${i}`, timestamp: i }));
    const unsubscribe = jest.fn();
    mockFind.mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, ok: any, _onError: any, limit: number) => {
      ok(all.slice(-limit));
      return unsubscribe;
    });
    const { ref, done } = mount();
    await done;
    expect(ref.current!.messages).toHaveLength(50);

    await act(async () => ref.current!.loadOlder());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(ref.current!.messages).toHaveLength(70);
    expect(ref.current!.messages[0]!.id).toBe('m0');

    await act(async () => ref.current!.loadOlder());
    expect(mockSubscribe).toHaveBeenCalledTimes(2);
  });

  it('si fallan los anteriores, los que ya estaban se quedan y reload los vuelve a pedir', async () => {
    const page = Array.from({ length: 50 }, (_, i) => ({ id: `m${i}`, from: 'f1', text: `${i}`, timestamp: i }));
    mockFind.mockResolvedValue('s1');
    mockSubscribe.mockImplementation((_id: any, ok: any, onError: any, limit: number) => {
      if (limit > 50) onError(new Error('sin red'));
      else ok(page);
      return jest.fn();
    });
    const { ref, done } = mount();
    await done;
    await act(async () => ref.current!.loadOlder());
    expect(ref.current!.error).toBe('No pudimos cargar los mensajes.');
    expect(ref.current!.messages).toHaveLength(50);

    await act(async () => ref.current!.reload());
    expect(mockSubscribe).toHaveBeenLastCalledWith('s1', expect.any(Function), expect.any(Function), 100);
  });

  it('sin usuario no busca ni se suscribe y deja de cargar', async () => {
    const { ref, done } = mount(null);
    await done;
    expect(mockFind).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
  });
});
