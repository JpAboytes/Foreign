import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockPush = jest.fn();
let mockCategory = 'mentors';
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, MaterialIcons: icon, FontAwesome5: icon, MaterialCommunityIcons: icon, Feather: icon };
});
jest.mock('../../hooks/useManageUsers', () => ({
  useManageUsers: () => ({
    categories: [],
    activeCategory: { id: mockCategory, name: 'Categoría', icon: null },
    items: [],
    filteredItems: [],
    loading: true,
    error: null,
    searchQuery: '',
  }),
}));

import ManagementScreen from '../../app/(drawer)/(adminTabs)/manageUsers';

const render = () => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<ManagementScreen />);
  });
  return tree;
};

beforeEach(() => {
  mockPush.mockClear();
});

describe('manageUsers: botón flotante', () => {
  it('en mentores se muestra y abre addMentor', () => {
    mockCategory = 'mentors';
    const button = render().root.findAllByProps({ testID: 'admin-add-mentor' })[0];
    expect(button.props.accessibilityLabel).toBe('Agregar mentor');
    act(() => {
      button.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith({ pathname: './addMentor' });
  });

  it.each(['users', 'posts', 'locations', 'forums'])('no se muestra en %s', (category) => {
    mockCategory = category;
    expect(render().root.findAllByProps({ testID: 'admin-add-mentor' })).toHaveLength(0);
  });
});
