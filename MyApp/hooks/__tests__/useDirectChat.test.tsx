import React from 'react';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockFind: any = jest.fn();
const mockSubscribe: any = jest.fn();
jest.mock('../../services/chatService', () => ({
  findDirectSession: (...a: any[]) => mockFind(...a),
  subscribeToChatMessages: (...a: any[]) => mockSubscribe(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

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
    expect(mockSubscribe).toHaveBeenCalledWith('s1', expect.any(Function), expect.any(Function));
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

  it('sin usuario no busca ni se suscribe y deja de cargar', async () => {
    const { ref, done } = mount(null);
    await done;
    expect(mockFind).not.toHaveBeenCalled();
    expect(ref.current!.loading).toBe(false);
  });
});
