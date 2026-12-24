import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../services/mentorService', () => ({}));

import MentorCard from '../mentor/MentorCard';

const render = (rating?: number) => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      <MentorCard mentor={{ uid: 'm1', email: null, name: 'Marta', rating }} onPress={() => {}} />
    );
  });
  return JSON.stringify(tree.toJSON());
};

describe('MentorCard', () => {
  it('sin calificación dice «Nuevo» y no inventa estrellas', () => {
    const output = render();
    expect(output).toContain('Nuevo');
    expect(output).not.toContain('4.5');
  });

  it('con calificación muestra la real', () => {
    const output = render(3.8);
    expect(output).toContain('3.8');
    expect(output).not.toContain('Nuevo');
  });
});
