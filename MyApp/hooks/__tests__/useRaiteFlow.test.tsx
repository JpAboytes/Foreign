import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from '../../utils/alerts';
import { useRaiteFlow } from '../useRaiteFlow';

const mockAccept = jest.fn<(id: string) => Promise<void>>();
const mockGetRaiteRequest = jest.fn<(id: string) => Promise<unknown>>();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('../../services/raiteService', () => ({
  getRaiteRequest: (id: string) => mockGetRaiteRequest(id),
  acceptRaiteRequest: (id: string) => mockAccept(id),
  subscribeToRaitesForMe: () => () => {},
}));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../context/RaiteContext', () => ({ useRaite: () => ({ setHasActiveRaiteRequest: jest.fn() }) }));
// Como el router: los parámetros son un objeto nuevo en cada render.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({ ...mockParams }),
}));

const HERE = { latitude: 32.6, longitude: -115.4 };
let flow: ReturnType<typeof useRaiteFlow>;
let tree: ReturnType<typeof create> | undefined;

function Probe({ location }: { location: typeof HERE | null }) {
  flow = useRaiteFlow('yo', location);
  return null;
}

const show = async (params: Record<string, string>, location: typeof HERE | null = HERE) => {
  mockParams = params;
  await act(async () => {
    if (tree) tree.update(<Probe location={location} />);
    else tree = create(<Probe location={location} />);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  mockAccept.mockReset();
  mockPush.mockReset();
  jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => {});
  mockGetRaiteRequest.mockReset();
  mockGetRaiteRequest.mockResolvedValue({ requesterId: 'ana', requesterName: 'Ana', to: HERE, status: 'pending' });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

describe('useRaiteFlow', () => {
  it('la alerta de un aviso se consulta una vez, se cierra y vuelve a abrir con otro aviso del mismo amigo', async () => {
    const params = { showRaiteRequest: 'ana', fromUserId: 'ana' };
    await show({ ...params, openedAt: '1' });
    expect(flow.raiteAlertModalVisible).toBe(true);
    await act(async () => flow.rejectRaiteAlert());
    expect(flow.raiteAlertModalVisible).toBe(false);
    expect(mockGetRaiteRequest).toHaveBeenCalledTimes(1);

    await show({ ...params, openedAt: '2' });
    expect(flow.raiteAlertModalVisible).toBe(true);
    expect(mockGetRaiteRequest).toHaveBeenCalledTimes(2);
  });

  it('tocar el aviso de una solicitud que ya no está, o sin red, lo dice en vez de no hacer nada', async () => {
    mockGetRaiteRequest.mockResolvedValue(null);
    await show({ showRaiteRequest: 'ana', fromUserId: 'ana', openedAt: '1' });
    expect(Alert.alert).toHaveBeenLastCalledWith('Solicitud no disponible', expect.any(String));
    mockGetRaiteRequest.mockRejectedValue(new Error('sin red'));
    await show({ showRaiteRequest: 'ana', fromUserId: 'ana', openedAt: '2' });
    expect(Alert.alert).toHaveBeenLastCalledWith('Error', expect.any(String));
    expect(flow.raiteAlertModalVisible).toBe(false);
  });

  it('al aceptar una solicitud que ya no está cierra la alerta; con otro error la deja para reintentar', async () => {
    await show({ showRaiteRequest: 'ana', fromUserId: 'ana', openedAt: '1' });
    mockAccept.mockRejectedValue(new Error('sin red'));
    await act(async () => flow.handleAcceptRaite());
    expect(flow.raiteAlertModalVisible).toBe(true);
    mockAccept.mockRejectedValue({ code: 'P0002' });
    mockGetRaiteRequest.mockResolvedValue(null);
    await act(async () => flow.handleAcceptRaite());
    expect(Alert.alert).toHaveBeenLastCalledWith('Solicitud no disponible', expect.any(String));
    expect(flow).toMatchObject({ raiteAlertModalVisible: false, selectedFriendRaite: null, busy: false });
    expect(mockPush).not.toHaveBeenCalled();
  });

  describe('si la solicitud ya no está pendiente al aceptarla', () => {
    beforeEach(async () => {
      await show({ showRaiteRequest: 'ana', fromUserId: 'ana', openedAt: '1' });
      mockAccept.mockRejectedValue({ code: 'P0002' });
    });

    it('abre el chat cuando un intento anterior sí la aceptó', async () => {
      mockGetRaiteRequest.mockResolvedValue({ requesterId: 'ana', status: 'accepted', acceptedBy: 'yo' });
      await act(async () => flow.handleAcceptRaite());
      expect(mockPush).toHaveBeenCalledWith('/extra/chat?friendId=ana&friendName=Ana');
      expect(flow.raiteAlertModalVisible).toBe(false);
      expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('avisa cuando la aceptó otra persona', async () => {
      mockGetRaiteRequest.mockResolvedValue({ requesterId: 'ana', status: 'accepted', acceptedBy: 'beto' });
      await act(async () => flow.handleAcceptRaite());
      expect(Alert.alert).toHaveBeenLastCalledWith('Solicitud no disponible', expect.any(String));
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('deja la alerta para reintentar cuando no se pudo comprobar', async () => {
      mockGetRaiteRequest.mockRejectedValue(new Error('sin red'));
      await act(async () => flow.handleAcceptRaite());
      expect(Alert.alert).toHaveBeenLastCalledWith('Error', 'No se pudo aceptar la solicitud.');
      expect(flow.raiteAlertModalVisible).toBe(true);
    });
  });

  it('«Pedir raite» desde Raites espera la ubicación y empieza una sola vez por toque', async () => {
    await show({ askRaite: '1' }, null);
    expect(flow).toMatchObject({ isRaiteActive: false, waitingForLocation: true });
    await show({ askRaite: '1' });
    expect(flow).toMatchObject({ isRaiteActive: true, waitingForLocation: false });
    await act(async () => flow.toggleRaiteMode());
    await show({ askRaite: '1' }, { ...HERE });
    expect(flow.isRaiteActive).toBe(false);
    await show({ askRaite: '2' });
    expect(flow.isRaiteActive).toBe(true);
  });
});
