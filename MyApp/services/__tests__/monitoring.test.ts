import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';

const mockInit = jest.fn();
const mockCapture = jest.fn();
const mockBreadcrumb = jest.fn();
const mockWrap = jest.fn((c: any, _options?: any) => c);

jest.mock('@sentry/react-native', () => ({
  init: (...a: any[]) => mockInit(...a),
  captureException: (...a: any[]) => mockCapture(...a),
  addBreadcrumb: (...a: any[]) => mockBreadcrumb(...a),
  wrap: (c: any, o: any) => mockWrap(c, o),
}));

const load = () => {
  let mod: typeof import('../monitoring');
  jest.isolateModules(() => {
    mod = require('../monitoring');
  });
  return mod!;
};

describe('monitoring', () => {
  const original = { ...process.env };
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    delete process.env.EXPO_PUBLIC_APP_ENV;
  });
  afterEach(() => {
    process.env = { ...original };
  });

  it('sin DSN no inicializa ni reporta ni envuelve', () => {
    const m = load();
    const Root = () => null;
    m.initMonitoring();
    m.captureError(new Error('x'), { a: 1 });
    expect(mockInit).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
    expect(m.wrapRoot(Root)).toBe(Root);
    expect(mockWrap).not.toHaveBeenCalled();
  });

  it('con DSN inicializa sin PII, con muestreo bajo y entorno', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
    process.env.EXPO_PUBLIC_APP_ENV = 'preview';
    const m = load();
    m.initMonitoring();
    m.initMonitoring();
    expect(mockInit).toHaveBeenCalledTimes(1);
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ sendDefaultPii: false, tracesSampleRate: 0.1, environment: 'preview' }),
    );
  });

  it('con DSN reporta errores con contexto y envuelve la raíz', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
    const m = load();
    const err = new Error('boom');
    m.captureError(err, { screen: 'map' });
    expect(mockCapture).toHaveBeenCalledWith(err, { extra: { screen: 'map' } });
    m.wrapRoot(() => null);
    expect(mockWrap).toHaveBeenCalledTimes(1);
    // El texto de los componentes tocados (mensajes, nombres) no se manda.
    expect(mockWrap.mock.calls[0][1]).toEqual({ touchEventBoundaryProps: { extractTextFromChildren: false } });
  });

  it('logError sin DSN no lanza ni reporta', () => {
    const m = load();
    expect(() => m.logError('falló', new Error('x'))).not.toThrow();
    expect(() => m.logError('sin error')).not.toThrow();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('logError con DSN reporta el error con el mensaje como contexto', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const m = load();
    const err = new Error('boom');
    m.logError('Error al cargar', err, { screen: 'map' });
    expect(mockCapture).toHaveBeenCalledWith(err, { extra: { message: 'Error al cargar', screen: 'map' } });
    m.logError('Sin objeto de error');
    const [created] = mockCapture.mock.calls[1] as [Error];
    expect(created).toBeInstanceOf(Error);
    expect(created.message).toBe('Sin objeto de error');
    spy.mockRestore();
  });

  it('logError no reporta los rechazos del filtro de contenido', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    let m: any;
    let ObjectionableContentError: any;
    jest.isolateModules(() => {
      m = require('../monitoring');
      ({ ObjectionableContentError } = require('../../utils/contentFilter'));
    });
    m.logError('Error creando post', new ObjectionableContentError());
    m.logError('Error creando post', { code: 'P0001', hint: 'objectionable_content', message: 'x' });
    expect(mockCapture).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('logWarning añade breadcrumb con DSN y no hace nada sin DSN', () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    load().logWarning('aviso');
    expect(mockBreadcrumb).not.toHaveBeenCalled();
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
    load().logWarning('aviso', { a: 1 });
    expect(mockBreadcrumb).toHaveBeenCalledWith({ level: 'warning', message: 'aviso', data: { a: 1 } });
    expect(mockCapture).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
