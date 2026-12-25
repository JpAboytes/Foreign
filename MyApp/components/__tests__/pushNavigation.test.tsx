import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

let mockSegments: string[] = [];
let mockOpen: (route: string) => void;
const mockRouter = { push: jest.fn() };
const mockInitial: any = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useSegments: () => mockSegments }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/pushService', () => ({
  getInitialPushRoute: () => mockInitial(),
  subscribeToPushEvents: ({ onOpened }: any) => {
    mockOpen = onOpened;
    return () => {};
  },
}));

import PushNavigation from '../PushNavigation';

let tree: TestRenderer.ReactTestRenderer;
const onReceived = () => {};
const show = (segments: string[], userId: string | null = 'u1') =>
  act(async () => {
    mockSegments = segments;
    const element = <PushNavigation userId={userId} onReceived={onReceived} />;
    if (tree) tree.update(element);
    else tree = TestRenderer.create(element);
  });

beforeEach(() => {
  tree = undefined as any;
  mockRouter.push.mockReset();
  mockInitial.mockReset().mockResolvedValue('/extra/raites');
});

describe('PushNavigation', () => {
  it('con la app cerrada, abre la pantalla cuando la entrada ya mandó al inicio, y una sola vez', async () => {
    await show([]);
    await show(['login']);
    expect(mockRouter.push).not.toHaveBeenCalled();

    await show(['(drawer)', '(tabs)', 'feed']);
    await show(['extra', 'raites']);
    expect(mockRouter.push.mock.calls).toEqual([['/extra/raites']]);
  });

  it('también desde el inicio de los administradores, que comparte la ruta «/» con la entrada', async () => {
    await show([]);
    await show(['(drawer)', '(adminTabs)']);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('con la app abierta la abre al tocarla', async () => {
    mockInitial.mockResolvedValue(null);
    await show(['(drawer)', '(tabs)', 'feed']);
    await act(async () => mockOpen('/extra/raites'));
    expect(mockRouter.push).toHaveBeenCalledWith('/extra/raites');
  });

  it('se olvida si se cierra la sesión sin haber llegado al inicio', async () => {
    await show(['login']);
    await show(['login'], null);
    mockInitial.mockResolvedValue(null);
    await show(['(drawer)', '(tabs)', 'feed'], 'u2');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
