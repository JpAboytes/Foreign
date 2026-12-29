import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockCreate: any = jest.fn();
const mockPick: any = jest.fn();
const mockBack = jest.fn();
let mockIds = 0;
const mockUser: any = { user: { id: 'yo' }, userProfile: null };
jest.mock('expo-crypto', () => ({ randomUUID: () => `id${++mockIds}` }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false, canAskAgain: true }, jest.fn(), jest.fn()],
}));
jest.mock('expo-router', () => ({
  useNavigation: () => ({ isFocused: () => true }),
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockUser }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/imageService', () => ({ pickImageFromLibrary: () => mockPick() }));
jest.mock('../../services/postService', () => ({ createPost: (...a: any[]) => mockCreate(...a) }));

import CreatePostScreen from '../../app/extra/createPost';
import { Alert } from '../../utils/alerts';

let tree: TestRenderer.ReactTestRenderer;
const find = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const press = (testID: string) => act(async () => find(testID).props.onPress());
const write = (text: string) => act(async () => find('create-post-caption').props.onChangeText(text));

beforeEach(async () => {
  mockIds = 0;
  mockBack.mockReset();
  mockPick.mockReset().mockResolvedValue('file:///a.jpg');
  mockCreate.mockReset().mockResolvedValue('p1');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await act(async () => { tree = TestRenderer.create(<CreatePostScreen />); });
  await press('create-post-gallery');
});

describe('mandar una postal', () => {
  it('reintentar la misma postal reusa el id; con otro texto es otra', async () => {
    mockCreate.mockRejectedValueOnce(new Error('sin red')).mockRejectedValueOnce(new Error('sin red'));
    await write('Hola');
    await press('create-post-submit');
    expect(mockBack).not.toHaveBeenCalled();
    await press('create-post-submit');
    await write('Hola a todos');
    await press('create-post-submit');
    expect(mockCreate.mock.calls.map(([post]: any[]) => [post.id, post.caption])).toEqual([
      ['id1', 'Hola'], ['id1', 'Hola'], ['id2', 'Hola a todos'],
    ]);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
