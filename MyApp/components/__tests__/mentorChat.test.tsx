import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

const mockMentors = [
  { uid: 'm1', name: 'Ana', email: null },
  { uid: 'yo', name: 'Yo Mentor', email: null },
];
// La animación de las siluetas necesita el módulo nativo.
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../context/UserContext', () => ({
  useUser: () => ({ user: { id: 'yo' }, userProfile: { uid: 'yo' } }),
}));
jest.mock('../../hooks/useMentors', () => ({
  useMentors: () => ({
    mentors: mockMentors,
    loading: false,
    refreshing: false,
    error: null,
    reload: jest.fn(),
    filter: { searchTerm: '', university: null },
    updateFilter: jest.fn(),
    refreshMentors: jest.fn(),
  }),
}));

jest.mock('../../hooks/useAuth', () => ({
  useAuth: () => [{ user: { id: 'yo' } }],
}));
jest.mock('../../hooks/useBlockedIds', () => ({
  useBlockedIds: () => ({ blockedIds: [] }),
}));
jest.mock('../../services/moderationService', () => ({
  excludeBlocked: (items: unknown[]) => items,
}));
const mockSession = {
  id: 's1',
  mentorId: 'yo',
  studentId: 'e1',
  lastMessage: 'Hola',
  lastMessageTimestamp: null,
  unreadCount: 1,
  student: { id: 'e1', name: 'Luis', photo: '' },
};
jest.mock('../../hooks/useChats', () => ({
  useChats: () => ({
    chatSessions: [mockSession],
    loading: { sessions: false },
    error: null,
    reload: jest.fn(),
  }),
}));

import MentorDetailModal from '../mentor/MentorDetailModal';
import MentorCard from '../mentor/MentorCard';
import ChatSessionCard from '../mentor/ChatSessionCard';
import MentorListScreen from '../../app/extra/mentorList';
import ReceivedChatsScreen from '../../app/extra/receivedChats';

type Tree = TestRenderer.ReactTestRenderer;
const mounted: Tree[] = [];

const render = async (element: React.ReactElement) => {
  let tree!: Tree;
  await act(async () => {
    tree = TestRenderer.create(element);
  });
  mounted.push(tree);
  return tree;
};
const startButtons = (t: Tree) => t.root.findAllByProps({ testID: 'mentor-start-chat', accessibilityRole: 'button' });

const openMentor = async (tree: Tree, index: number) => {
  await act(async () => {
    tree.root.findAllByType(MentorCard)[index].props.onPress(mockMentors[index]);
  });
};

beforeEach(() => {
  mockPush.mockClear();
});

// Desmontar cancela los temporizadores de FlatList.
afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((tree) => tree.unmount());
  });
});

describe('MentorDetailModal: enviar mensaje', () => {
  it('llama a onStartChat con el uid del mentor', async () => {
    const onStartChat = jest.fn();
    const tree = await render(
      <MentorDetailModal mentor={mockMentors[0]} isVisible onClose={jest.fn()} onStartChat={onStartChat} />
    );
    const button = startButtons(tree)[0];
    expect(button.props.accessibilityRole).toBe('button');
    await act(async () => { button.props.onPress(); });
    expect(onStartChat).toHaveBeenCalledWith('m1');
  });

  it('no muestra el botón sin onStartChat', async () => {
    const tree = await render(
      <MentorDetailModal mentor={mockMentors[0]} isVisible onClose={jest.fn()} />
    );
    expect(startButtons(tree)).toHaveLength(0);
  });
});

describe('mentorList: iniciar chat', () => {
  it('navega a /extra/chat con el mentor y cierra el modal', async () => {
    const tree = await render(<MentorListScreen />);
    await openMentor(tree, 0);
    await act(async () => { startButtons(tree)[0].props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/extra/chat',
      params: { friendId: 'm1', friendName: 'Ana' },
    });
    expect(tree.root.findByType(MentorDetailModal).props.isVisible).toBe(false);
  });

  it('no ofrece chat con uno mismo', async () => {
    const tree = await render(<MentorListScreen />);
    await openMentor(tree, 1);
    expect(tree.root.findByType(MentorDetailModal).props.isVisible).toBe(true);
    expect(startButtons(tree)).toHaveLength(0);
  });
});

describe('receivedChats: abrir conversación', () => {
  it('navega a /extra/chat con el estudiante', async () => {
    const tree = await render(<ReceivedChatsScreen />);
    await act(async () => {
      tree.root.findByType(ChatSessionCard).props.onPress(mockSession);
    });
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/extra/chat',
      params: { friendId: 'e1', friendName: 'Luis' },
    });
  });
});
