import React from 'react';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockFocused = true;
let mockParams: Record<string, string> = {};
const mockService: Record<string, any> = {
  listUniversityRequests: jest.fn(),
  listAdminUniversities: jest.fn(),
  approveUniversityRequest: jest.fn(),
  rejectUniversityRequest: jest.fn(),
  addUniversityDomain: jest.fn(),
  removeUniversityDomain: jest.fn(),
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => ({ isFocused: () => mockFocused }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof React>('react').useEffect(effect, [effect]),
  Stack: { Screen: () => null },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
// En iPhone cada hoja espera a que baje la anterior; eso lo cubre sheet.test.
jest.mock('../ui/Sheet', () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/adminUniversityService', () => ({
  listUniversityRequests: () => mockService.listUniversityRequests(),
  listAdminUniversities: () => mockService.listAdminUniversities(),
  approveUniversityRequest: (...a: any[]) => mockService.approveUniversityRequest(...a),
  rejectUniversityRequest: (...a: any[]) => mockService.rejectUniversityRequest(...a),
  addUniversityDomain: (...a: any[]) => mockService.addUniversityDomain(...a),
  removeUniversityDomain: (...a: any[]) => mockService.removeUniversityDomain(...a),
}));

import { Alert } from '../../utils/alerts';
import ResolveRequestScreen from '../admin/ResolveRequestScreen';
import Universities from '../../app/(drawer)/(adminTabs)/universities';
import Activate from '../../app/(drawer)/(adminTabs)/activateUniversity';
import Join from '../../app/(drawer)/(adminTabs)/joinUniversity';
import Detail from '../../app/(drawer)/(adminTabs)/universityDetail';

const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

const request = (id: string, campus: string, domain: string | null = 'uca.mx') => ({
  id, campus, domain, name: 'Universidad Costa Azul', city: campus, state: 'Baja California',
  createdAt: '2026-12-25T10:00:00Z', hasCampus: false,
});
const IPN = {
  shortName: 'IPN', name: 'Instituto Politécnico Nacional',
  campuses: [{ id: 'z', campus: 'Zacatenco', city: 'CDMX', state: 'Ciudad de México' }],
  domains: [{ domain: 'ipn.mx', verifiedCount: 118 }],
};

const render = async (element: React.ReactElement) => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(element);
  });
  return tree.root;
};
const byId = (root: TestRenderer.ReactTestInstance, testID: string) => root.findAllByProps({ testID })[0]!;
const press = (root: TestRenderer.ReactTestInstance, testID: string) => act(async () => { byId(root, testID).props.onPress(); });
const type = (root: TestRenderer.ReactTestInstance, testID: string, text: string) =>
  act(async () => { root.findAll((n) => n.props.testID === testID && n.props.onChangeText)[0]!.props.onChangeText(text); });
const has = (root: TestRenderer.ReactTestInstance, text: string) => root.findAll((n) => n.props.children === text).length > 0;
const lastAlert = () => alertSpy.mock.calls.at(-1)!;
const confirm = () => act(async () => { lastAlert()[2]!.at(-1)!.onPress!(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockParams = { requestId: 'a', shortName: 'IPN' };
  mockService.listUniversityRequests.mockResolvedValue([request('a', 'Ensenada'), request('b', 'Ensenada'), request('c', 'Rosarito')]);
  mockService.listAdminUniversities.mockResolvedValue([IPN]);
});

describe('solicitudes', () => {
  it('rechaza el grupo con el texto editado y vuelve a leer la lista', async () => {
    mockService.rejectUniversityRequest.mockResolvedValue('ok');
    const root = await render(<Universities />);
    await press(root, 'request-reject-uca.mx');
    expect(byId(root, 'reject-text').props.value).toContain('en Ensenada');
    await press(root, 'reject-reason-other');
    expect(byId(root, 'reject-confirm').props.disabled).toBe(true);
    await type(root, 'reject-text', ' Escribe el nombre oficial. ');
    mockService.listUniversityRequests.mockResolvedValue([]);
    await press(root, 'reject-confirm');
    expect(mockService.rejectUniversityRequest).toHaveBeenCalledWith('a', 'Escribe el nombre oficial.');
    expect(byId(root, 'requests-empty')).toBeTruthy();
  });

  it('si falla la conexión avisa y no cierra la hoja', async () => {
    mockService.rejectUniversityRequest.mockRejectedValue(new Error('sin red'));
    const root = await render(<Universities />);
    await press(root, 'request-reject-uca.mx');
    await press(root, 'reject-confirm');
    expect(lastAlert()[0]).toBe('No se guardó el cambio');
    expect(byId(root, 'reject-confirm').props.loading).toBe(false);
  });

  it('un error al cargar se puede reintentar', async () => {
    mockService.listUniversityRequests.mockRejectedValueOnce(new Error('sin red'));
    const root = await render(<Universities />);
    expect(has(root, 'No pudimos cargar las solicitudes.')).toBe(true);
    await act(async () => root.findAll((n) => n.props.title === 'Reintentar')[0]!.props.onPress());
    expect(byId(root, 'request-group-uca.mx')).toBeTruthy();
  });
});

describe('activar', () => {
  it('pide siglas y ubicaciones antes de confirmar', async () => {
    const root = await render(<Activate />);
    await press(root, 'activate-submit');
    expect(alertSpy).not.toHaveBeenCalled();
    expect(byId(root, 'activate-short-name').props.error).toBe('Escribe las siglas.');
    expect(byId(root, 'activate-location-ensenada').props.error).toContain('Pega la latitud');
  });

  it('avisa de quien se queda sin campus y manda solo los que se crean', async () => {
    mockService.approveUniversityRequest.mockResolvedValue({ status: 'ok', university: 'UCOSTA' });
    const root = await render(<Activate />);
    await type(root, 'activate-short-name', 'UCOSTA ');
    await type(root, 'activate-location-ensenada', '31.8650, -116.6210');
    await press(root, 'activate-remove-rosarito');
    await press(root, 'activate-submit');
    expect(lastAlert()[0]).toBe('¿Activar UCOSTA?');
    expect(lastAlert()[1]).toBe(
      'Saldrá en el selector de todos. 3 personas quedarán verificadas y recibirán su aviso. 1 persona se quedará sin campus y tendrá que elegirlo.',
    );
    expect(mockService.approveUniversityRequest).not.toHaveBeenCalled();
    await confirm();
    expect(mockService.approveUniversityRequest).toHaveBeenCalledWith({
      requestId: 'a', shortName: 'UCOSTA', name: 'Universidad Costa Azul',
      campuses: [{ campus: 'Ensenada', city: 'Ensenada', state: 'Baja California', latitude: 31.865, longitude: -116.621, request_ids: ['a', 'b'] }],
    });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('con siglas repetidas dice de quién son y no sale', async () => {
    mockService.approveUniversityRequest.mockResolvedValue({ status: 'short_name_taken', university: 'UCA', name: 'Ciencias Aplicadas' });
    const root = await render(<Activate />);
    await type(root, 'activate-short-name', 'UCA');
    await type(root, 'activate-location-ensenada', '31.8, -116.6');
    await type(root, 'activate-location-rosarito', '32.3, -117.0');
    await press(root, 'activate-submit');
    await confirm();
    expect(byId(root, 'activate-short-name').props.error).toBe('UCA ya es de Ciencias Aplicadas. Usa otras, como «UCA Ensenada».');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('si ya regresó mientras se guardaba, no vuelve a regresar', async () => {
    let finish!: (result: unknown) => void;
    mockService.approveUniversityRequest.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const root = await render(<Activate />);
    await type(root, 'activate-short-name', 'UCOSTA');
    await type(root, 'activate-location-ensenada', '31.8, -116.6');
    await type(root, 'activate-location-rosarito', '32.3, -117.0');
    await press(root, 'activate-submit');
    await confirm();
    mockFocused = false;
    await act(async () => finish({ status: 'ok', university: 'UCOSTA' }));
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('corregir una ubicación no vuelve a subir la pantalla', async () => {
    const root = await render(<Activate />);
    const key = () => root.findByType(ResolveRequestScreen).props.scrollUpKey;
    await press(root, 'activate-submit');
    expect(key()).toBe(1);
    await type(root, 'activate-location-ensenada', '31');
    await type(root, 'activate-location-ensenada', '31.8');
    expect(key()).toBe(1);
  });

  it('una solicitud que ya no está en revisión no se puede activar', async () => {
    mockParams = { requestId: 'otra' };
    const root = await render(<Activate />);
    expect(byId(root, 'resolve-gone')).toBeTruthy();
    expect(root.findAllByProps({ testID: 'activate-submit' })).toHaveLength(0);
  });
});

describe('unir', () => {
  it('propone la universidad y el campus del mismo nombre', async () => {
    mockService.listUniversityRequests.mockResolvedValue([{ ...request('a', 'Zacatenco', 'alumno.ipn.mx'), name: 'IPN' }]);
    mockService.approveUniversityRequest.mockResolvedValue({ status: 'ok', university: 'IPN' });
    const root = await render(<Join />);
    expect(byId(root, 'join-outcome').props.text).toContain('Se aprueba alumno.ipn.mx para IPN.');
    await press(root, 'join-submit');
    expect(lastAlert()[1]).toBe('1 persona quedará verificada y recibirá su aviso.');
    await confirm();
    expect(mockService.approveUniversityRequest).toHaveBeenCalledWith({
      requestId: 'a', shortName: 'IPN', campuses: [{ campus: 'Zacatenco', request_ids: ['a'] }],
    });
  });

  it('crea el campus que falta con los datos de la solicitud', async () => {
    mockService.listUniversityRequests.mockResolvedValue([request('a', 'Culiacán', 'ipn.mx')]);
    mockService.approveUniversityRequest.mockResolvedValue({ status: 'already_resolved' });
    const root = await render(<Join />);
    await press(root, 'join-campus-culiacan-new');
    await press(root, 'join-submit');
    expect(byId(root, 'join-new-location-culiacan').props.error).toContain('Pega la latitud');
    await type(root, 'join-new-location-culiacan', '24.8, -107.4');
    await type(root, 'join-new-city-culiacan', 'Culiacán Rosales');
    await press(root, 'join-submit');
    await confirm();
    expect(mockService.approveUniversityRequest.mock.calls[0][0].campuses).toEqual([
      { campus: 'Culiacán', city: 'Culiacán Rosales', state: 'Baja California', latitude: 24.8, longitude: -107.4, request_ids: ['a'] },
    ]);
    expect(lastAlert()[0]).toBe('Esta solicitud ya se resolvió');
  });
});

describe('dominios', () => {
  it('retirar dice a cuántas personas afecta y espera la confirmación', async () => {
    mockService.removeUniversityDomain.mockResolvedValue(undefined);
    const root = await render(<Detail />);
    await press(root, 'remove-domain-ipn.mx');
    expect(lastAlert()[1]).toBe('118 personas perderán la insignia y el acceso a Raites en este momento.');
    expect(mockService.removeUniversityDomain).not.toHaveBeenCalled();
    await confirm();
    expect(mockService.removeUniversityDomain).toHaveBeenCalledWith('ipn.mx');
  });

  it('si se retira pero falla la recarga, avisa que la lista no está al día', async () => {
    mockService.removeUniversityDomain.mockResolvedValue(undefined);
    const root = await render(<Detail />);
    mockService.listAdminUniversities.mockRejectedValue(new Error('sin red'));
    await press(root, 'remove-domain-ipn.mx');
    await confirm();
    expect(has(root, 'No pudimos cargar las universidades.')).toBe(true);
  });

  it('un dominio personal se rechaza junto al campo', async () => {
    mockService.addUniversityDomain.mockResolvedValue({ status: 'personal' });
    const root = await render(<Detail />);
    await press(root, 'add-domain');
    await type(root, 'add-domain-input', '@Gmail.com');
    await press(root, 'add-domain-save');
    expect(mockService.addUniversityDomain).toHaveBeenCalledWith('gmail.com', 'IPN');
    expect(byId(root, 'add-domain-input').props.error).toBe('gmail.com es un correo personal. No se puede aprobar.');
  });
});
