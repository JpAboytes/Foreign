import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import TestRenderer, { act } from 'react-test-renderer';

const mockGet: any = jest.fn();
const mockSend: any = jest.fn();
const mockUser: { current: any } = { current: null };
jest.mock('expo-router', () => ({ useFocusEffect: (cb: any) => require('react').useEffect(cb, [cb]) }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser.current }));
jest.mock('../../services/suggestionService', () => ({ getSuggestions: (...a: any[]) => mockGet(...a) }));
jest.mock('../../services/profileService', () => ({ sendFriendRequest: (...a: any[]) => mockSend(...a) }));

import { useSuggestions } from '../useSuggestions';

const ref: { current: ReturnType<typeof useSuggestions> } = { current: null as any };
function Harness() {
  ref.current = useSuggestions(10);
  return null;
}
const mount = () => act(async () => { TestRenderer.create(<Harness />); });

beforeEach(() => {
  mockGet.mockReset().mockResolvedValue([{ id: 'p1' }]);
  mockSend.mockReset().mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockUser.current = { user: { id: 'u1' }, userProfile: { campusId: 'c1', originState: 'Sonora', interests: ['arte'] } };
});

describe('useSuggestions', () => {
  it('carga las sugerencias', async () => {
    await mount();
    expect(mockGet).toHaveBeenCalledWith(10);
    expect(ref.current).toMatchObject({ loading: false, error: null, profileIncomplete: false });
    expect(ref.current.suggestions).toHaveLength(1);
  });

  it('expone el error y se recupera al reintentar', async () => {
    mockGet.mockRejectedValueOnce(new Error('red'));
    await mount();
    expect(ref.current.error).toBe('No pudimos cargar las sugerencias.');
    await act(async () => { await ref.current.reload(); });
    expect(ref.current.error).toBeNull();
    expect(ref.current.suggestions).toHaveLength(1);
  });

  it('agregar deja la solicitud como enviada', async () => {
    await mount();
    await act(async () => { await ref.current.add('p1'); });
    expect(mockSend).toHaveBeenCalledWith('u1', 'p1');
    expect(ref.current.requests).toEqual({ p1: 'sent' });
  });

  it('si ya había una solicitud entre los dos, avisa y la persona sale de la lista', async () => {
    await mount();
    mockSend.mockRejectedValueOnce({ code: '23505' });
    mockGet.mockResolvedValueOnce([]);
    await act(async () => { await ref.current.add('p1'); });
    expect(Alert.alert).toHaveBeenCalledWith('Solicitud pendiente', expect.stringContaining('Ya hay una solicitud'));
    expect(ref.current.requests).toEqual({});
    expect(ref.current.suggestions).toEqual([]);
  });

  it('si la base vuelve a sugerir a alguien, se le puede agregar otra vez', async () => {
    await mount();
    await act(async () => { await ref.current.add('p1'); });
    await act(async () => { await ref.current.refresh(); });
    expect(ref.current.requests).toEqual({});
  });

  it('una lista pedida antes de enviar la solicitud no regresa «Agregar»', async () => {
    await mount();
    let answer: any;
    mockGet.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    let slow: any;
    await act(async () => { slow = ref.current.refresh(); });
    await act(async () => { await ref.current.add('p1'); });
    await act(async () => { answer([{ id: 'p1' }]); await slow; });
    expect(ref.current.requests).toEqual({ p1: 'sent' });
  });

  it('si falla el envío avisa y permite reintentar', async () => {
    mockSend.mockRejectedValueOnce(new Error('red'));
    await mount();
    await act(async () => { await ref.current.add('p1'); });
    expect(ref.current.requests).toEqual({});
    expect(Alert.alert).toHaveBeenCalled();
  });

  it('avisa que falta completar el perfil', async () => {
    mockUser.current = { user: { id: 'u1' }, userProfile: { interests: [] } };
    await mount();
    expect(ref.current.profileIncomplete).toBe(true);
  });
});
