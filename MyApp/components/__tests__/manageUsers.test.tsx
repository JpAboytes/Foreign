import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockPush = jest.fn();
let mockCategory = 'mentors';
const mockRefresh = jest.fn();
const mockUseManageUsers: any = jest.fn();
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({ category: 'forums' }),
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
    require('react').useEffect(effect, [effect]);
  },
}));
jest.mock('@expo/vector-icons', () => {
  const icon = () => null;
  return { Ionicons: icon, MaterialIcons: icon, FontAwesome5: icon, MaterialCommunityIcons: icon, Feather: icon };
});
jest.mock('../../hooks/useManageUsers', () => ({
  useManageUsers: (category?: string) => {
    mockUseManageUsers(category);
    return {
      refreshSilently: mockRefresh,
      categories: [],
      activeCategory: { id: mockCategory, name: 'Categoría', icon: null },
      items: [],
      filteredItems: [],
      loading: true,
      error: null,
      searchQuery: '',
    };
  },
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
  mockRefresh.mockClear();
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

describe('manageUsers: navegación', () => {
  it('abre la categoría que llega del panel', () => {
    render();
    expect(mockUseManageUsers).toHaveBeenLastCalledWith('forums');
  });

  it('actualiza la lista al volver, no en la primera entrada', () => {
    render();
    expect(mockRefresh).not.toHaveBeenCalled();
    act(() => mockFocus());
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});
