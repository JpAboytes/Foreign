import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockCreate: any = jest.fn();
jest.mock('expo-image-picker', () => ({}));
jest.mock('../../services/mapService', () => ({ createLocation: (...a: any[]) => mockCreate(...a) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));

import { useAddPlace } from '../useAddPlace';

const onSaved = jest.fn();
const ref: { current: ReturnType<typeof useAddPlace> } = { current: null as any };
const Harness = () => { ref.current = useAddPlace('me', onSaved); return null; };
const coordinate = { latitude: 1, longitude: 2 };
const run = (fn: () => any) => act(async () => { await fn(); });

beforeEach(async () => {
  onSaved.mockReset();
  mockCreate.mockReset().mockResolvedValue('id');
  await run(() => { TestRenderer.create(<Harness />); });
  await run(() => ref.current.toggleAddingPlace());
  await run(() => ref.current.handleLongPress({ nativeEvent: { coordinate } }));
});

describe('useAddPlace', () => {
  it('guarda lo que la persona escribió y eligió', async () => {
    expect(ref.current.formVisible).toBe(true);
    await run(() =>
      ref.current.updateDraft({ name: 'Tacos', description: 'Baratos', category: 'restaurant', visibility: 'friends', stars: 4 })
    );
    await run(() => ref.current.save());
    expect(mockCreate).toHaveBeenCalledWith('me', {
      title: 'Tacos', description: 'Baratos', coords: coordinate, types: ['restaurant'],
      visibility: 'friends', rating: 4, images: [],
    });
    expect(onSaved).toHaveBeenCalled();
    expect(ref.current).toMatchObject({ formVisible: false, isAddingPlace: false });
    expect(ref.current.draft).toMatchObject({ name: '', visibility: 'community' });
  });

  it('pide nombre, categoría y calificación', async () => {
    await run(() => ref.current.save());
    expect(ref.current.error).toContain('nombre');
    await run(() => ref.current.updateDraft({ name: 'Tacos' }));
    await run(() => ref.current.save());
    expect(ref.current.error).toContain('categoría');
    await run(() => ref.current.updateDraft({ category: 'other' }));
    await run(() => ref.current.save());
    expect(ref.current.error).toContain('calificación');
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('no se puede cerrar mientras guarda', async () => {
    let finish!: () => void;
    mockCreate.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    await run(() => ref.current.updateDraft({ name: 'Tacos', category: 'other', stars: 5 }));
    await run(() => { ref.current.save(); });
    await run(() => ref.current.cancel());
    expect(ref.current).toMatchObject({ formVisible: true, saving: true });
    await run(() => finish());
    expect(ref.current.formVisible).toBe(false);
  });

  it('si falla conserva lo escrito y avisa', async () => {
    mockCreate.mockRejectedValue(new Error('red'));
    await run(() => ref.current.updateDraft({ name: 'Tacos', category: 'other', stars: 5 }));
    await run(() => ref.current.save());
    expect(ref.current.error).toContain('No pudimos guardar');
    expect(ref.current).toMatchObject({ formVisible: true, saving: false });
    expect(ref.current.draft.name).toBe('Tacos');
  });
});
