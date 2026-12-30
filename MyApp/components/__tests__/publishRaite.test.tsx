import React from 'react';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../raites/whenRaitesEnabled', () => ({ whenRaitesEnabled: (Screen: unknown) => Screen }));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  usePreventRemove: () => {},
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../ui/SelectField', () => ({ __esModule: true, default: () => null }));
jest.mock('../raites/SafetySheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));
const mockPublish = jest.fn<(...a: unknown[]) => Promise<string>>();
const mockFind = jest.fn<(...a: unknown[]) => Promise<string | null>>();
jest.mock('../../services/raiteTripService', () => ({
  ...jest.requireActual<object>('../../services/raiteTripService'),
  publishRaite: (...a: unknown[]) => mockPublish(...a),
  findPublishedRaite: (...a: unknown[]) => mockFind(...a),
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/adultConfirmationService', () => ({ hasConfirmedAdult: async () => true }));
jest.mock('../../services/raiteTipsService', () => ({ hasSeenRaiteTips: async () => true }));
jest.mock('../../context/UserContext', () => ({ useUser: () => ({ user: { id: 'yo' } }) }));

import { RaiteError } from '../../services/raiteTripService';
import PublishRaite from '../../app/extra/publishRaite';

let tree: TestRenderer.ReactTestRenderer;
const node = (testID: string) => tree.root.findAll((n) => n.props.testID === testID)[0];
const write = (testID: string, text: string) => act(() => node(testID).props.onChangeText(text));
const submit = () => act(async () => node('publish-submit').props.onPress());
const published = (raiteId: string) =>
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/extra/raiteDetail', params: { raiteId, published: '1' } });

beforeEach(async () => {
  await act(async () => { tree = TestRenderer.create(<PublishRaite />); });
  write('publish-origin', 'Mexicali');
  write('publish-destination', 'Hermosillo');
});
afterEach(() => {
  act(() => tree.unmount());
  mockPublish.mockReset();
  mockFind.mockReset();
  mockReplace.mockReset();
});

it('si el raite sí había llegado no lo publica otra vez', async () => {
  mockPublish.mockRejectedValueOnce(new Error('sin red'));
  await submit();
  mockFind.mockResolvedValueOnce('r1');
  await submit();
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(mockFind).toHaveBeenCalledWith('yo', expect.objectContaining({ origin: 'Mexicali' }));
  published('r1');
});

it('si no había llegado lo publica, y mientras no pueda comprobarlo no manda nada', async () => {
  mockPublish.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce('r2');
  await submit();
  mockFind.mockRejectedValueOnce(new Error('sigue sin red')).mockResolvedValueOnce(null);
  await submit();
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(node('publish-error').props.title).toBe('No se pudo. Revisa tu conexión e inténtalo de nuevo.');
  await submit();
  published('r2');
});

it('no busca si el servidor lo rechazó o si cambió el raite', async () => {
  mockPublish
    .mockRejectedValueOnce(new RaiteError('too_many_active'))
    .mockRejectedValueOnce(new Error('sin red'))
    .mockResolvedValueOnce('r3');
  await submit();
  await submit();
  write('publish-destination', 'Tijuana');
  await submit();
  expect(mockFind).not.toHaveBeenCalled();
  published('r3');
});
