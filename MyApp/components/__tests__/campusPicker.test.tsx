import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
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
const open = async (value = { campusId: null as string | null, university: '' }) => {
  await act(async () => {
    tree = TestRenderer.create(<CampusPicker value={value} onChange={onChange} />);
  });
  await press('campus-picker');
};

beforeEach(() => {
  onChange.mockReset();
  mockGetCampuses.mockReset().mockResolvedValue(campuses);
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

  it('permite escribir una universidad que no está', async () => {
    await open();
    await type('campus-picker-search', 'Unison');
    await press('campus-picker-custom');
    await type('campus-picker-custom-input', '  Universidad de Sonora ');
    await press('campus-picker-custom-save');
    expect(onChange).toHaveBeenCalledWith({ campusId: null, university: 'Universidad de Sonora' });
  });

  it('si falla la carga ofrece reintentar y todavía deja escribirla', async () => {
    mockGetCampuses.mockRejectedValueOnce(new Error('red'));
    await open();
    expect(has('campus-picker-custom')).toBe(true);
    const errorState = tree.root.findByType(ErrorState);
    expect(errorState.props.message).toContain('No pudimos cargar los campus');
    await act(async () => { errorState.props.onRetry(); });
    expect(has('campus-picker-option-c1')).toBe(true);
  });
});
