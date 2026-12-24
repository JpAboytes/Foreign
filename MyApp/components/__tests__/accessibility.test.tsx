import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, Feather: icon };
});

import AdminItemCard from '../admin/AdminItemCard';

function render(element: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(element);
  });
  return tree;
}

describe('accesibilidad de botones de icono', () => {
  it('AdminItemCard expone las etiquetas de editar y eliminar', () => {
    const tree = render(
      <AdminItemCard
        category="users"
        item={{ id: 'u1', name: 'Ana', email: 'ana@example.com' } as any}
        onEdit={jest.fn()}
        onDelete={jest.fn()}
      />,
    );
    for (const label of ['Editar', 'Eliminar']) {
      const button = tree.root.findByProps({ accessibilityLabel: label });
      expect(button.props.accessibilityRole).toBe('button');
    }
  });
});
