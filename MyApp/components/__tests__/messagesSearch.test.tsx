import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useFocusEffect: jest.fn() }));
// Sin variables de entorno en las pruebas: cualquier servicio que importe la pantalla tronaría al crear el cliente.
jest.mock('../../services/supabase/client', () => ({ supabase: {} }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
// La animación de las siluetas necesita el módulo nativo.
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../services/moderationService', () => ({
  excludeBlocked: (items: { id: string }[], blocked: string[]) => items.filter((item) => !blocked.includes(item.id)),
}));
const mockBlockedIds = ['bloqueado'];
jest.mock('../../hooks/useBlockedIds', () => ({ useBlockedIds: () => ({ blockedIds: mockBlockedIds }) }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => [{ user: { id: 'yo' }, isLoading: false }] }));
const mockConversations = [
  { id: 'jose', name: 'José', lastMessage: 'Nos vemos en Física', timestamp: 3 },
  { id: 'ana', name: 'Ana', lastMessage: 'Va', timestamp: 2 },
  { id: 'bloqueado', name: 'José Luis', lastMessage: 'Hola', timestamp: 1 },
];
jest.mock('../../hooks/useDirectConversations', () => ({
  useDirectConversations: () => ({ conversations: mockConversations, loading: false, error: null, reload: jest.fn() }),
}));

import MessagesScreen from '../../app/extra/messages';
import ConversationRow from '../chat/ConversationRow';
import SearchField from '../ui/SearchField';

let tree: TestRenderer.ReactTestRenderer;
const names = () => tree.root.findAllByType(ConversationRow).map((row) => row.props.name);
const search = (text: string) => act(async () => tree.root.findByType(SearchField).props.onChangeText(text));

// Desmontar cancela los temporizadores de FlatList.
afterEach(() => {
  act(() => tree.unmount());
});

describe('buscar en «Mensajes»', () => {
  it('no distingue acentos ni un espacio al final, y no muestra a bloqueados', async () => {
    await act(async () => {
      tree = TestRenderer.create(<MessagesScreen />);
    });
    expect(names()).toEqual(['José', 'Ana']);
    await search('jose ');
    expect(names()).toEqual(['José']);
    await search('fisica');
    expect(names()).toEqual(['José']);
    await search('   ');
    expect(names()).toEqual(['José', 'Ana']);
    await search('pedro');
    expect(names()).toEqual([]);
  });
});
