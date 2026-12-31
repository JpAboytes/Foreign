import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../profile/CampusPicker', () => () => null);
jest.mock('../profile/OriginStatePicker', () => () => null);

import CampusPicker from '../profile/CampusPicker';
import OriginStatePicker from '../profile/OriginStatePicker';
import ProfileEditForm from '../profile/ProfileEditForm';
import { Alert } from '../../utils/alerts';

const profile: any = { uid: 'u1', email: null, name: 'Ana', origin: 'Hermosillo', interests: ['música'] };
const onSave: any = jest.fn(async () => undefined);
const onRequest = jest.fn();
let tree: TestRenderer.ReactTestRenderer;

const type = (label: string, value: string) =>
  act(async () => { tree.root.findAll((n) => n.props.label === label && n.props.onChangeText)[0].props.onChangeText(value); });
const change = (picker: any, value: unknown) => act(async () => { tree.root.findByType(picker).props.onChange(value); });
const save = () =>
  act(async () => { await tree.root.findAll((n) => n.props.title === 'Guardar' && n.props.onPress)[0].props.onPress(); });

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => {
    tree = TestRenderer.create(
      <ProfileEditForm profile={profile} onSave={onSave} onCancel={jest.fn()} onRequestUniversity={onRequest} />
    );
  });
});
afterEach(() => {
  act(() => tree.unmount());
});

describe('Editar perfil', () => {
  it('solo manda lo que se cambió, para no regresar lo guardado en otra pantalla', async () => {
    await type('Nombre completo', ' Ana Paula ');
    await save();
    expect(onSave).toHaveBeenCalledWith({ name: 'Ana Paula' });
  });

  it('el campus va siempre con su universidad, y se puede borrar un dato', async () => {
    await change(CampusPicker, { campusId: 'c1', university: 'CETYS' });
    await change(OriginStatePicker, 'Sonora');
    await type('Ciudad de origen (opcional)', '');
    await act(async () => { tree.root.findAllByProps({ testID: 'edit-profile-interest-música' })[0].props.onPress(); });
    await save();
    expect(onSave).toHaveBeenCalledWith({
      campusId: 'c1', university: 'CETYS', originState: 'Sonora', origin: '', interests: [],
    });
  });

  it('si un cambio no se pudo confirmar y se deshace, se vuelve a mandar el valor de antes', async () => {
    await type('Nombre completo', 'Ana Paula');
    await save();
    await type('Nombre completo', 'Ana');
    await save();
    expect(onSave).toHaveBeenLastCalledWith({ name: 'Ana' });
  });

  it('solo avisa que se perderán cambios si los hay', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await act(async () => { tree.root.findByType(CampusPicker as any).props.onRequest('UCA'); });
    expect(onRequest).toHaveBeenCalledWith('UCA');
    await change(OriginStatePicker, 'Sonora');
    await act(async () => { tree.root.findByType(CampusPicker as any).props.onRequest('UCA'); });
    expect(onRequest).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalled();
  });
});
