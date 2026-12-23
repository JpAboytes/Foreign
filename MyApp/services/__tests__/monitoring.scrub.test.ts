import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';

const mockInit = jest.fn();
jest.mock('@sentry/react-native', () => ({ init: (...a: any[]) => mockInit(...a) }));

// SDK real de @sentry/core (build CJS, el que Jest puede cargar sin transformar).
const core = require('../../node_modules/@sentry/core/build/cjs/index.js');

const KEY = 'AIzaSyFAKEFAKEFAKEFAKEFAKEFAKE';
const PLACES = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=tacos&location=19.43%2C-99.13&key=${KEY}`;
const PLACES_CLEAN = 'https://maps.googleapis.com/maps/api/place/textsearch/json';
const DEEP_LINK = 'foreign://reset-password#access_token=secreto-acceso&refresh_token=secreto-refresh';
const SUPABASE = 'https://abc.supabase.co/rest/v1/profiles?id=eq.usuario-secreto&select=*';
const SECRETS = [KEY, 'tacos', '19.43', 'secreto-', 'usuario-secreto'];

const expectClean = (data: unknown) => {
  const json = JSON.stringify(data);
  SECRETS.forEach((secret) => expect(json).not.toContain(secret));
};

let options: any;
const originalDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

beforeAll(() => {
  process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://abc@o0.ingest.sentry.io/1';
  jest.isolateModules(() => require('../monitoring').initMonitoring());
  options = mockInit.mock.calls[0][0];
});
afterAll(() => {
  if (originalDsn === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  else process.env.EXPO_PUBLIC_SENTRY_DSN = originalDsn;
});

describe('hooks de limpieza pasados a Sentry.init', () => {
  it('limpia breadcrumbs de red, deep link y consola', () => {
    const crumbs = [
      { category: 'xhr', type: 'http', data: { method: 'GET', url: PLACES, status_code: 200 } },
      { category: 'deeplink', message: DEEP_LINK, data: { url: DEEP_LINK } },
      { category: 'console', message: `falló ${SUPABASE}`, data: { arguments: ['falló', new Error(SUPABASE)] } },
    ].map((crumb) => options.beforeBreadcrumb(crumb));
    expectClean(crumbs);
    expect(crumbs[0].data).toEqual({ method: 'GET', url: PLACES_CLEAN, status_code: 200 });
  });

  it('apaga los breadcrumbs de red nativos y mantiene la configuración de privacidad', () => {
    expect(options).toMatchObject({ enableNetworkBreadcrumbs: false, sendDefaultPii: false, tracesSampleRate: 0.1 });
  });

  it('descarta el dato si la limpieza falla', () => {
    const broken = {
      get url(): string {
        throw new Error('roto');
      },
    };
    expect(options.beforeBreadcrumb({ data: broken })).toBeNull();
    expect(options.beforeSend({ extra: broken })).toBeNull();
    expect(options.beforeSendTransaction({ extra: broken })).toBeNull();
    expect(options.beforeSendSpan({ span_id: 's', description: PLACES, data: broken })).toEqual({
      span_id: 's',
      description: undefined,
      data: {},
    });
  });
});

describe('con el cliente real de @sentry/core y un transporte falso', () => {
  it('no sale ningún secreto en eventos de error ni en transacciones', async () => {
    const sent: any[] = [];
    class TestClient extends core.Client {
      eventFromException(error: Error) {
        return Promise.resolve({
          exception: {
            values: [
              {
                type: error.name,
                value: error.message,
                stacktrace: { frames: [{ filename: 'app:///main.jsbundle', lineno: 1, colno: 2 }] },
              },
            ],
          },
        });
      }
      eventFromMessage(message: string) {
        return Promise.resolve({ message });
      }
    }
    core.initAndBind(TestClient, {
      ...options,
      integrations: [],
      stackParser: () => [],
      transport: () => ({
        send: (envelope: unknown) => {
          sent.push(envelope);
          return Promise.resolve({});
        },
        flush: () => Promise.resolve(true),
      }),
      tracesSampleRate: 1,
    });

    core.addBreadcrumb({ category: 'xhr', type: 'http', data: { url: PLACES } });
    core.captureException(new Error(`GET ${SUPABASE}`), {
      captureContext: { extra: { link: DEEP_LINK }, contexts: { auth: { url: DEEP_LINK } } },
    });

    // Span http.client tal como lo crea la instrumentación de fetch del SDK (nombre de la transacción con URL).
    core.startSpan({ name: `abrir ${DEEP_LINK}`, op: 'navigation' }, () => {
      const spans: Record<string, any> = {};
      const handlerData: any = { fetchData: { method: 'GET', url: `${PLACES}#access_token=secreto-hash` }, args: [PLACES], startTimestamp: Date.now() };
      core.instrumentFetchRequest(handlerData, () => true, () => false, spans, { spanOrigin: 'auto.http.browser' });
      core.instrumentFetchRequest(
        { ...handlerData, endTimestamp: Date.now(), response: { status: 200 } },
        () => true,
        () => false,
        spans,
        { spanOrigin: 'auto.http.browser' },
      );
    });
    await core.flush(1000);

    const items = sent.flatMap((envelope) => envelope[1].map(([header, payload]: any[]) => [header.type, payload]));
    const event = items.find(([type]) => type === 'event')?.[1];
    const transaction = items.find(([type]) => type === 'transaction')?.[1];
    expectClean(sent);
    expect(event.exception.values[0].value).toBe('GET https://abc.supabase.co/rest/v1/profiles');
    expect(event.exception.values[0].stacktrace.frames).toEqual([{ filename: 'app:///main.jsbundle', lineno: 1, colno: 2 }]);
    expect(event.breadcrumbs[0].data.url).toBe(PLACES_CLEAN);
    expect(transaction.transaction).toBe('abrir foreign://reset-password');
    expect(transaction.spans[0].description).toBe(`GET ${PLACES_CLEAN}`);
    expect(transaction.spans[0].data['url.full']).toBe(PLACES_CLEAN);
    expect(transaction.spans[0].data).not.toHaveProperty('http.query');
    expect(transaction.spans[0].data).not.toHaveProperty('http.fragment');
  });
});
