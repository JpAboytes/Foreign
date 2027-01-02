// Prueba delete-account/apple.ts con las respuestas de Apple simuladas. Cómo correrla: ver supabase/tests/README.md.
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { clientSecret, exchangeCode, readAppleConfig, revokeToken } from '../../functions/delete-account/apple.ts';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { APPLE_TEAM_ID: 'EQUIPO', APPLE_KEY_ID: 'LLAVE', APPLE_PRIVATE_KEY: pem };
const config = readAppleConfig((name) => env[name]);

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const mockApple = (status, body) => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, params: Object.fromEntries(init.body) });
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  };
  return calls;
};
const idToken = (sub) => `x.${Buffer.from(JSON.stringify({ sub, name: 'Peña' })).toString('base64url')}.x`;

test('sin algún secreto no hay configuración', () => {
  for (const missing of Object.keys(env)) {
    assert.equal(readAppleConfig((name) => (name === missing ? undefined : env[name])), null);
  }
});

test('el secreto lleva los datos que pide Apple y su firma ES256 es válida', async () => {
  // El panel de Supabase puede guardar el .p8 con saltos, con «\n» escritos o en un renglón.
  for (const key of [pem, pem.replaceAll('\n', '\\n'), pem.replaceAll('\n', ' ')]) {
    const [header, claims, signature] = (await clientSecret({ ...config, privateKey: key }, 1000)).split('.');
    const parse = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
    assert.deepEqual(parse(header), { alg: 'ES256', kid: 'LLAVE' });
    assert.deepEqual(parse(claims), {
      iss: 'EQUIPO', iat: 1000, exp: 1300, aud: 'https://appleid.apple.com', sub: 'mx.foreign.app',
    });
    assert.ok(verify('sha256', Buffer.from(`${header}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url')));
  }
});

test('cambia el código por el refresh token y lo revoca', async () => {
  let calls = mockApple(200, { id_token: idToken('ana'), refresh_token: 'refresco' });
  assert.equal(await exchangeCode(config, 'codigo', 'ana'), 'refresco');
  assert.equal(calls[0].url, 'https://appleid.apple.com/auth/token');
  assert.equal(calls[0].params.code, 'codigo');
  assert.equal(calls[0].params.grant_type, 'authorization_code');
  assert.equal(calls[0].params.client_id, 'mx.foreign.app');

  calls = mockApple(200);
  await revokeToken(config, 'refresco');
  assert.equal(calls[0].url, 'https://appleid.apple.com/auth/revoke');
  assert.equal(calls[0].params.token, 'refresco');
  assert.equal(calls[0].params.token_type_hint, 'refresh_token');
});

test('rechaza el código de otra cuenta de Apple', async () => {
  mockApple(200, { id_token: idToken('otra'), refresh_token: 'refresco' });
  await assert.rejects(exchangeCode(config, 'codigo', 'ana'), /otra cuenta/);
});

test('un error de Apple lanza con su código y sin el token', async () => {
  mockApple(400, { error: 'invalid_grant' });
  await assert.rejects(exchangeCode(config, 'codigo-secreto', 'ana'), (e) =>
    e.message.includes('invalid_grant') && !e.message.includes('codigo-secreto'));
});
