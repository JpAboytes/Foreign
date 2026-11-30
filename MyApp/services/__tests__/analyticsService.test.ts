import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';

const mockInsert = jest.fn<(...a: any[]) => Promise<any>>();
const mockGetSession = jest.fn<() => Promise<any>>();
const mockCapture = jest.fn();

jest.mock('../supabase/client', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession() },
    from: (table: string) => ({ insert: (...a: any[]) => mockInsert(table, ...a) }),
  },
}));
jest.mock('../monitoring', () => ({ captureError: (...a: any[]) => mockCapture(...a) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.3' } } }));

import { track, trackScreen, normalizePath, sanitizeProps, __resetAnalyticsForTests } from '../analyticsService';

const UUID = '123e4567-e89b-42d3-a456-426614174000';

describe('analyticsService', () => {
  const original = process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;

  beforeEach(() => {
    jest.clearAllMocks();
    __resetAnalyticsForTests();
    process.env.EXPO_PUBLIC_ANALYTICS_ENABLED = 'true'; // __DEV__ es true en Jest
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    mockInsert.mockResolvedValue({ error: null });
  });
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;
    else process.env.EXPO_PUBLIC_ANALYTICS_ENABLED = original;
  });

  it('inserta el evento con plataforma y versión', async () => {
    await track('post_created', { ok: true });
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const [table, row] = mockInsert.mock.calls[0] as any[];
    expect(table).toBe('analytics_events');
    expect(row).toMatchObject({ name: 'post_created', props: { ok: true }, app_version: '1.2.3' });
    expect(['ios', 'android', 'web']).toContain(row.platform);
    expect(row.user_id).toBeUndefined();
  });

  it('no hace nada sin sesión', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await track('x_event');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('no hace nada si está desactivada o en __DEV__ sin la variable', async () => {
    process.env.EXPO_PUBLIC_ANALYTICS_ENABLED = 'false';
    await track('x_event');
    delete process.env.EXPO_PUBLIC_ANALYTICS_ENABLED;
    await track('x_event');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('sanea las props', () => {
    const many: Record<string, unknown> = {};
    for (let i = 0; i < 15; i++) many[`k${i}`] = i;
    expect(Object.keys(sanitizeProps(many))).toHaveLength(10);
    expect(
      sanitizeProps({
        a: 'ok',
        b: 'x'.repeat(101),
        c: 3,
        d: false,
        e: { nested: 1 },
        f: [1],
        g: null,
        h: undefined,
        i: NaN,
        j: () => 1,
      })
    ).toEqual({ a: 'ok', c: 3, d: false });
  });

  it('normaliza rutas con IDs', () => {
    expect(normalizePath(`/extra/post/${UUID}`)).toBe('/extra/post/:id');
    expect(normalizePath('/extra/chat/12345?x=1')).toBe('/extra/chat/:id');
    expect(normalizePath('/(drawer)/(tabs)/feed')).toBe('/(drawer)/(tabs)/feed');
    expect(normalizePath('/')).toBe('/');
  });

  it('trackScreen registra la ruta normalizada y deduplica la misma ruta consecutiva', async () => {
    await trackScreen(`/extra/post/${UUID}`);
    await trackScreen('/extra/post/42');
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect((mockInsert.mock.calls[0] as any[])[1]).toMatchObject({
      name: 'screen_view',
      props: { screen: '/extra/post/:id' },
    });
    await trackScreen('/feed');
    await trackScreen(`/extra/post/${UUID}`);
    expect(mockInsert).toHaveBeenCalledTimes(3);
  });

  it('nunca lanza si el insert falla o rechaza', async () => {
    mockInsert.mockResolvedValueOnce({ error: new Error('rls') });
    await expect(track('x_event')).resolves.toBeUndefined();
    mockInsert.mockRejectedValueOnce(new Error('red'));
    await expect(track('x_event')).resolves.toBeUndefined();
    mockGetSession.mockRejectedValueOnce(new Error('sesión'));
    await expect(track('x_event')).resolves.toBeUndefined();
    expect(mockCapture).toHaveBeenCalledTimes(3);
  });
});
