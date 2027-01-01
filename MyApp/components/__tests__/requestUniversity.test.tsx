import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from '../../utils/alerts';

const mockRouter = {
  push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true,
};
const mockParams: { current: any } = { current: {} };
const mockSession: { current: any } = { current: null };
const mockLatest: any = jest.fn();
const mockSubmit: any = jest.fn();
const mockSend: any = jest.fn();
const mockConfirm: any = jest.fn();
const mockUpdate: any = jest.fn();
const mockPrevent: { current: any } = { current: null };

jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams.current,
  usePreventRemove: (blocked: boolean, callback: any) => {
    mockPrevent.current = { blocked, callback };
  },
}));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 100 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../ui/Skeleton', () => ({ __esModule: true, default: () => null, SkeletonGroup: () => null }));
jest.mock('../../context/UserContext', () => ({ useUser: () => mockSession.current }));
jest.mock('../../services/monitoring', () => ({ logError: jest.fn() }));
jest.mock('../../services/profileService', () => ({ updateUserProfile: (...a: any[]) => mockUpdate(...a) }));
jest.mock('../../services/campusService', () => ({
  getActiveCampuses: async () => [
    { id: 'c1', shortName: 'CETYS', university: 'CETYS Universidad', campus: 'Mexicali', city: 'Mexicali', state: 'Baja California' },
  ],
  campusLabel: (c: any) => `${c.shortName}, ${c.campus}`,
}));
jest.mock('../../services/universityService', () => ({
  getMyUniversityRequest: () => mockLatest(),
  submitUniversityRequest: (...a: any[]) => mockSubmit(...a),
  sendUniversityCode: (...a: any[]) => mockSend(...a),
  confirmUniversityCode: (...a: any[]) => mockConfirm(...a),
}));

import RequestUniversityScreen from '../../app/extra/requestUniversity';

let tree: TestRenderer.ReactTestRenderer;
const all = (id: string) => tree.root.findAll((n) => n.props.testID === id);
const field = (id: string) => all(id).find((n) => n.props.onChangeText)!;
const press = (id: string) => act(async () => { await all(id).find((n) => n.props.onPress)!.props.onPress(); });
const type = (id: string, value: string) => act(async () => { field(id).props.onChangeText(value); });
const shown = () => JSON.stringify(tree.toJSON());
const mount = async () => {
  await act(async () => { tree = TestRenderer.create(<RequestUniversityScreen />); });
};
const previous = {
  status: 'awaiting_code', name: 'Universidad Costa Azul', campus: 'Ensenada', city: 'Ensenada', state: 'Baja California',
  email: 'ana@ucostaazul.mx',
};
let alert: any;

beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockParams.current = {};
  mockSession.current = { user: { id: 'u1', email: 'ana@gmail.com' }, userProfile: { campusId: null }, refreshProfile: jest.fn(async () => {}) };
  mockLatest.mockReset().mockResolvedValue(null);
  mockSubmit.mockReset();
  mockSend.mockReset().mockResolvedValue('ok');
  mockConfirm.mockReset();
  mockUpdate.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  act(() => tree.unmount());
});

describe('Solicitar universidad', () => {
  it('señala cada dato que falta sin llamar al servidor', async () => {
    await mount();
    await press('request-submit');
    for (const message of ['Escribe el nombre', 'Escribe tu campus', 'Escribe la ciudad', 'Elige el estado.', 'marca la opción de abajo']) {
      expect(shown()).toContain(message);
    }
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(shown()).toContain('No está afiliada a ninguna universidad');
  });

  it('manda el código, lo confirma, guarda el nombre en el perfil y abre Tu solicitud', async () => {
    mockLatest.mockResolvedValue(previous);
    mockSubmit.mockResolvedValue({ status: 'code_required' });
    mockConfirm.mockResolvedValue({ status: 'in_review' });
    await mount();
    await press('request-submit');
    expect(mockSend).toHaveBeenCalledWith('ana@ucostaazul.mx');

    // Regresar a corregir un dato no gasta otro código.
    await press('verify-other-email');
    await type('request-city', 'Tecate');
    await press('request-submit');
    expect(mockSend).toHaveBeenCalledTimes(1);

    await type('verify-code', '123456');
    await press('verify-confirm');
    expect(mockUpdate).toHaveBeenCalledWith('u1', { university: 'Universidad Costa Azul' });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('si se perdió la respuesta del código, reconoce que la solicitud ya entró', async () => {
    mockLatest.mockResolvedValue(previous);
    mockSubmit.mockResolvedValue({ status: 'code_required' });
    mockConfirm.mockResolvedValue({ status: 'expired' });
    await mount();
    await press('request-submit');
    mockLatest.mockResolvedValue({ ...previous, status: 'in_review' });
    await type('verify-code', '123456');
    await press('verify-confirm');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('recupera una solicitud a medias aunque el perfil tenga otro nombre; lo buscado sí empieza de cero', async () => {
    mockSession.current.userProfile = { campusId: null, university: 'UCA' };
    await mount();
    expect(field('request-name').props.value).toBe('UCA');
    act(() => tree.unmount());
    mockLatest.mockResolvedValue(previous);
    await mount();
    expect(field('request-name').props.value).toBe('Universidad Costa Azul');
    expect(field('request-city').props.value).toBe('Ensenada');
    act(() => tree.unmount());
    mockParams.current = { name: 'Instituto Norte' };
    await mount();
    expect(field('request-name').props.value).toBe('Instituto Norte');
    expect(field('request-city').props.value).toBe('');
  });

  it('sin correo manda directo y no toca un campus ya elegido', async () => {
    mockLatest.mockResolvedValue(previous);
    mockSession.current.userProfile = { campusId: 'c9' };
    mockSubmit.mockResolvedValue({ status: 'in_review' });
    await mount();
    await press('request-without-email');
    expect(shown()).toContain('Tu perfil no llevará la insignia');
    await press('request-submit');
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ email: null }));
    expect(mockSend).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('con el correo de la cuenta confirmado no habla de código', async () => {
    mockSession.current.user = {
      id: 'u1', email: 'ana@ucostaazul.mx', confirmation_sent_at: '2026-12-01T00:00:00Z', email_confirmed_at: '2026-12-01T00:05:00Z',
    };
    await mount();
    expect(field('request-email').props.value).toBe('ana@ucostaazul.mx');
    expect(shown()).toContain('Mandar solicitud');
    await type('request-email', 'otra@ucostaazul.mx');
    expect(shown()).toContain('Enviar código');
  });

  it('con una solicitud abierta va directo a Tu solicitud', async () => {
    mockLatest.mockResolvedValue({ ...previous, status: 'in_review' });
    await mount();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('un correo personal y el tope del día se explican junto al correo', async () => {
    mockLatest.mockResolvedValue(previous);
    mockSubmit.mockResolvedValueOnce({ status: 'personal_email' });
    await mount();
    await press('request-submit');
    expect(shown()).toContain('Ese correo es personal');
    mockSubmit.mockResolvedValueOnce({ status: 'code_required' });
    mockSend.mockResolvedValue('daily_limit');
    await press('request-submit');
    expect(shown()).toContain('Inténtalo mañana');
  });

  it('sin internet conserva los datos y deja reintentar', async () => {
    mockLatest.mockResolvedValue(previous);
    mockSubmit.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce({ status: 'code_required' });
    await mount();
    await press('request-submit');
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('No se mandó tu solicitud');
    expect(field('request-name').props.value).toBe('Universidad Costa Azul');
    await act(async () => { await buttons[1].onPress(); });
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  // Primer intento: la solicitud llega, pero se pierde la respuesta. Al reintentar, la base dice que ya hay una abierta.
  const retryAfterLostAnswer = async (opened: () => Promise<any>) => {
    mockLatest.mockResolvedValue(previous);
    mockSubmit.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce({ status: 'already_open' });
    await mount();
    await press('request-without-email');
    await press('request-submit');
    expect(mockUpdate).not.toHaveBeenCalled();
    mockLatest.mockImplementation(opened);
    await act(async () => { await alert.mock.calls[0][2][1].onPress(); });
  };

  it('si se perdió la respuesta al mandarla, al reintentar también guarda el nombre en el perfil', async () => {
    await retryAfterLostAnswer(async () => ({ ...previous, status: 'in_review', email: null }));
    expect(mockUpdate).toHaveBeenCalledWith('u1', { university: 'Universidad Costa Azul' });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it.each<[string, () => Promise<any>]>([
    ['es de otra universidad', async () => ({ ...previous, status: 'in_review', name: 'Instituto Norte' })],
    ['no se pudo leer', async () => { throw new Error('red'); }],
  ])('si la solicitud abierta %s, no toca el perfil y abre Tu solicitud', async (_case, opened) => {
    await retryAfterLostAnswer(opened);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/extra/universityRequest');
  });

  it('si el campus ya existe ofrece verificar ese correo', async () => {
    mockLatest.mockResolvedValue({ ...previous, email: 'ana@cetys.edu.mx' });
    mockSubmit.mockResolvedValue({ status: 'campus_exists', campusId: 'c1', university: 'CETYS' });
    await mount();
    await press('request-submit');
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Tu universidad ya está en Foreign');
    await act(async () => { await buttons[1].onPress(); });
    expect(mockUpdate).toHaveBeenCalledWith('u1', { campusId: 'c1', university: 'CETYS' });
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/extra/verifyUniversity', params: { email: 'ana@cetys.edu.mx' } });
  });

  it('avisa que la universidad ya está y pregunta antes de salir con datos', async () => {
    await mount();
    expect(mockPrevent.current.blocked).toBe(false);
    await type('request-name', 'cetys universidad');
    expect(all('request-listed').length).toBeGreaterThan(0);
    expect(mockPrevent.current.blocked).toBe(true);
    const repeat = jest.fn();
    act(() => mockPrevent.current.callback({ repeat }));
    expect(alert.mock.calls[0][0]).toBe('¿Salir sin mandar tu solicitud?');
    await act(async () => { alert.mock.calls[0][2][1].onPress(); });
    expect(repeat).toHaveBeenCalledTimes(1);
  });
});
