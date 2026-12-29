import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockIds}` }));

import { useRetryId } from '../useRetryId';

const ref: any = {};
const Harness = () => {
  Object.assign(ref, useRetryId());
  return null;
};

describe('useRetryId', () => {
  it('repite el id solo con la misma clave y antes de confirmar', () => {
    act(() => { TestRenderer.create(<Harness />); });
    expect(ref.idFor('yo', 'q1', 'hola')).toBe('id1');
    expect(ref.idFor('yo', 'q1', 'hola')).toBe('id1');
    expect(ref.idFor('yo', 'q2', 'hola')).toBe('id2');
    expect(ref.idFor('otra', 'q2', 'hola')).toBe('id3');
    ref.clear();
    expect(ref.idFor('otra', 'q2', 'hola')).toBe('id4');
  });
});
