import { describe, it, expect } from '@jest/globals';

import { scrubEvent, scrubString, scrubValue } from '../scrubUrls';

const PLACES =
  'https://maps.googleapis.com/maps/api/place/textsearch/json?query=tacos&location=19.43%2C-99.13&radius=2000&key=AIzaSyFAKEFAKEFAKEFAKEFAKEFAKE';
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl';

describe('scrubString', () => {
  it.each([
    [PLACES, 'https://maps.googleapis.com/maps/api/place/textsearch/json'],
    [`foreign://reset-password#access_token=${JWT}&refresh_token=abc&type=recovery`, 'foreign://reset-password'],
    ['mx.foreign.app://auth-callback?code=9f8e7d', 'mx.foreign.app://auth-callback'],
    ['mx.foreign.app:/oauthredirect?code=9f8e7d', 'mx.foreign.app:/oauthredirect'],
    ['exp+foreign://expo-development-client/?url=x', 'exp+foreign://expo-development-client/'],
    [
      'https://abc.supabase.co/rest/v1/profiles?id=eq.1111-2222&select=*',
      'https://abc.supabase.co/rest/v1/profiles',
    ],
    ['https://user:secreto@host.mx/ruta', 'https://host.mx/ruta'],
    ['falló GET https://a.mx/x?name=O\'Brien&z=1 con 500', 'falló GET https://a.mx/x con 500'],
  ])('limpia %s', (input, expected) => {
    expect(scrubString(input)).toBe(expected);
  });

  it.each([
    ['key=AIzaSy123&x=1', 'key=[Filtered]&x=1'],
    ['/auth-callback?code=abc123', '/auth-callback?code=[Filtered]'],
    ['#access_token=a.b&refresh_token=c', '#access_token=[Filtered]&refresh_token=[Filtered]'],
    ['password: hunter2', 'password: [Filtered]'],
    ['{"token":"abc","password":"x y"}', '{"token":"[Filtered]","password":"[Filtered]"}'],
    [`Authorization: Bearer ${JWT}`, 'Authorization: Bearer [Filtered]'],
    [`jwt inválido ${JWT}`, 'jwt inválido [Filtered]'],
    ['clave AIzaSyFAKEFAKEFAKEFAKEFAKEFAKE rechazada', 'clave [Filtered] rechazada'],
  ])('redacta %s', (input, expected) => {
    expect(scrubString(input)).toBe(expected);
    // Los breadcrumbs se limpian dos veces (al crearse y al enviar el evento).
    expect(scrubString(expected)).toBe(expected);
  });

  it.each([
    'Error code: 23505 duplicate key value violates unique constraint',
    'error.code=PGRST116',
    '{"code":"PGRST116","message":"no rows"}',
    'El código es incorrecto. ¿Olvidaste tu contraseña?',
    'duplicate key: posts_pkey; the token expired',
    'monkey=1 zipcode=64000',
    'Ver https://supabase.com/docs/guides/auth',
  ])('no altera el texto normal: %s', (text) => {
    expect(scrubString(text)).toBe(text);
  });

  it('termina rápido con entradas largas y repetitivas', () => {
    const inputs = ['a', 'a://', '-eyJ', 'https://x?', 'bearer ', 'key=', '"token":'].map((s) => s.repeat(20000));
    const start = Date.now();
    inputs.forEach(scrubString);
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

describe('scrubValue', () => {
  it('limpia objetos y arrays sin mutar el original', () => {
    const original = { list: [{ url: PLACES, status_code: 200, ok: true, nada: null }], 'http.query': '?key=1', token: 'abc' };
    const result = scrubValue(original);
    expect(result).toEqual({
      list: [{ url: 'https://maps.googleapis.com/maps/api/place/textsearch/json', status_code: 200, ok: true, nada: null }],
      token: '[Filtered]',
    });
    expect(original.list[0].url).toBe(PLACES);
    expect(original.token).toBe('abc');
  });

  it('limpia Error, URL y claves que son URLs', () => {
    const error = Object.assign(new Error(`no se pudo ${PLACES}`), { code: 'E1' });
    const result = scrubValue({ error, url: new URL('https://a.mx/x?key=1'), 'https://a.mx/y?key=1': 1 }) as any;
    expect(result.error.message).toBe('no se pudo https://maps.googleapis.com/maps/api/place/textsearch/json');
    expect(result.error.stack).not.toContain('AIza');
    expect(result.error.code).toBe('E1');
    expect(result.url).toBe('https://a.mx/x');
    expect(result['https://a.mx/y']).toBe(1);
  });

  it('soporta ciclos y corta la profundidad excesiva', () => {
    const cycle: any = { a: 1 };
    cycle.self = cycle;
    expect(scrubValue(cycle)).toEqual({ a: 1, self: '[Circular]' });
    let deep: any = { url: PLACES };
    for (let i = 0; i < 30; i++) deep = { deep };
    const json = JSON.stringify(scrubValue(deep));
    expect(json).toContain('[Truncated]');
    expect(json).not.toContain('AIza');
  });
});

describe('scrubEvent', () => {
  it('conserva frames, ids y debug_meta', () => {
    const frame = { filename: 'app:///main.jsbundle', abs_path: 'http://localhost:8081/index.bundle?platform=ios', lineno: 1, colno: 9 };
    const event = {
      event_id: 'abc123',
      debug_meta: { images: [{ type: 'sourcemap', code_file: 'app:///main.jsbundle', debug_id: 'd-1' }] },
      contexts: { trace: { trace_id: 'a'.repeat(32), span_id: 'b'.repeat(16) } },
      exception: { values: [{ type: 'Error', value: PLACES, stacktrace: { frames: [frame] } }] },
    };
    const result = scrubEvent(event);
    expect(result.exception.values[0].stacktrace.frames).toEqual([frame]);
    expect(result.exception.values[0].value).not.toContain('?');
    expect(result.debug_meta).toBe(event.debug_meta);
    expect(result.contexts).toEqual(event.contexts);
    expect(result.event_id).toBe('abc123');
  });
});
