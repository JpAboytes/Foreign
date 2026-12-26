import React from 'react';
import { describe, it, expect, jest, afterEach, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockGetCampuses: any = jest.fn();
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../services/campusService', () => ({
  getActiveCampuses: () => mockGetCampuses(),
  campusLabel: (c: any) => `${c.shortName}, ${c.campus}`,
}));

import ErrorState from '../common/ErrorState';
import CampusPicker from '../profile/CampusPicker';
import AppText from '../ui/AppText';

const texts = () => tree.root.findAllByType(AppText).map((n) => [n.props.children].flat().join('')).join('|');

const campus = (id: string, shortName: string, name: string, state: string) => ({
  id, shortName, campus: name, university: shortName, city: name, state, latitude: 0, longitude: 0,
});
const campuses = [
  campus('c1', 'CETYS', 'Mexicali', 'Baja California'),
  campus('c2', 'ITESM', 'Monterrey', 'Nuevo León'),
];

const onChange = jest.fn();
let tree: TestRenderer.ReactTestRenderer;
// CampusPicker recibe el mismo testID que su botón: se toma el nodo que responde al toque o al texto.
const byId = (id: string) =>
  tree.root.findAll((n) => n.props.testID === id && !!(n.props.onPress || n.props.onChangeText))[0];
const has = (id: string) => tree.root.findAllByProps({ testID: id }).length > 0;
const press = (id: string) => act(async () => { byId(id).props.onPress(); });
const type = (id: string, text: string) => act(async () => { byId(id).props.onChangeText(text); });
const onRequest = jest.fn();
const open = async ({ value = { campusId: null as string | null, university: '' }, signedIn = false } = {}) => {
  await act(async () => {
    tree = TestRenderer.create(
      <CampusPicker value={value} onChange={onChange} onRequest={signedIn ? onRequest : undefined} />,
    );
  });
  await press('campus-picker');
};

beforeEach(() => {
  onChange.mockReset();
  mockGetCampuses.mockReset().mockResolvedValue(campuses);
});

afterEach(() => {
  act(() => tree.unmount());
});

describe('CampusPicker', () => {
  it('muestra lo que devuelve la base, filtra y elige', async () => {
    await open();
    expect(has('campus-picker-option-c1') && has('campus-picker-option-c2')).toBe(true);
    await type('campus-picker-search', 'nuevo leon');
    expect(has('campus-picker-option-c1')).toBe(false);
    await press('campus-picker-option-c2');
    expect(onChange).toHaveBeenCalledWith({ campusId: 'c2', university: 'ITESM' });
  });

  it('sin sesión permite escribir una universidad que no está', async () => {
    await open();
    await type('campus-picker-search', 'Unison');
    expect(byId('campus-picker-custom-input').props.value).toBe('Unison');
    expect(has('campus-picker-request')).toBe(false);
    await type('campus-picker-custom-input', '  Universidad de Sonora ');
    await press('campus-picker-custom-save');
    expect(onChange).toHaveBeenCalledWith({ campusId: null, university: 'Universidad de Sonora' });
  });

  it('con sesión cierra el selector y abre la solicitud con lo que se buscó', async () => {
    await open({ signedIn: true });
    expect(texts()).toContain('No está afiliada a ninguna universidad');
    await type('campus-picker-search', 'costa azul ');
    expect(texts()).toContain('No encontramos «costa azul».');
    await press('campus-picker-request');
    expect(onRequest).toHaveBeenCalledWith('costa azul');
    expect(has('campus-picker-search')).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('si falla la carga ofrece reintentar y todavía deja escribirla', async () => {
    mockGetCampuses.mockRejectedValueOnce(new Error('red'));
    await open();
    expect(has('campus-picker-custom-input')).toBe(true);
    const errorState = tree.root.findByType(ErrorState);
    expect(errorState.props.message).toContain('No pudimos cargar los campus');
    await act(async () => { errorState.props.onRetry(); });
    expect(has('campus-picker-option-c1')).toBe(true);
  });
});
