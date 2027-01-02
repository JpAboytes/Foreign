// Revoca el acceso de «Iniciar sesión con Apple» al borrar la cuenta (App Review 5.1.1(v), TN3194).
// Secretos: APPLE_TEAM_ID, APPLE_KEY_ID y APPLE_PRIVATE_KEY (el .p8 completo). No registrar en logs códigos ni tokens.
// Sin dependencias de Deno, para probarlo con node:test (supabase/tests/functions/).
const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 10_000;

export interface AppleConfig {
  teamId: string;
  keyId: string;
  privateKey: string;
  // Con el acceso nativo de iOS, el client_id es el bundle id de la app.
  clientId: string;
}

export function readAppleConfig(env: (name: string) => string | undefined): AppleConfig | null {
  const teamId = env('APPLE_TEAM_ID')?.trim();
  const keyId = env('APPLE_KEY_ID')?.trim();
  const privateKey = env('APPLE_PRIVATE_KEY')?.trim();
  if (!teamId || !keyId || !privateKey) return null;
  return { teamId, keyId, privateKey, clientId: 'mx.foreign.app' };
}

const base64url = (data: string | ArrayBuffer): string => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// Acepta el .p8 con saltos de línea reales, como «\n» escritos o pegado en un solo renglón.
const pemToDer = (pem: string) => {
  const base64 = pem.replace(/-----[^-]+-----/g, '').replace(/\\n/g, '').replace(/\s/g, '');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
};

export async function clientSecret(config: AppleConfig, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(config.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: config.keyId }));
  const claims = base64url(JSON.stringify({
    iss: config.teamId, iat: now, exp: now + 300, aud: APPLE, sub: config.clientId,
  }));
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${header}.${claims}`),
  );
  return `${header}.${claims}.${base64url(signature)}`;
}

async function post(config: AppleConfig, path: string, params: Record<string, string>): Promise<Response> {
  const res = await fetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: await clientSecret(config), ...params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    // Solo el código de error de Apple (invalid_grant, invalid_client...).
    const code = (await res.json().catch(() => null))?.error;
    throw new Error(`Apple ${path} respondió ${res.status} ${typeof code === 'string' ? code : ''}`.trim());
  }
  return res;
}

// El id_token llega directo de Apple por TLS, así que basta con leerlo.
const subjectOf = (idToken: unknown): string | undefined => {
  if (typeof idToken !== 'string') return undefined;
  const payload = idToken.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
  return payload ? JSON.parse(atob(payload)).sub : undefined;
};

// Cambia el código de un solo uso (dura 5 minutos) por el refresh token que se va a revocar.
// Lanza si el código es de otra cuenta de Apple: no se debe revocar el acceso de alguien más.
export async function exchangeCode(config: AppleConfig, code: string, appleUserId: string): Promise<string> {
  const res = await post(config, '/auth/token', { grant_type: 'authorization_code', code });
  const tokens = await res.json();
  if (subjectOf(tokens.id_token) !== appleUserId) throw new Error('El código es de otra cuenta de Apple');
  if (typeof tokens.refresh_token !== 'string') throw new Error('Apple no devolvió refresh_token');
  return tokens.refresh_token;
}

export async function revokeToken(config: AppleConfig, refreshToken: string): Promise<void> {
  await post(config, '/auth/revoke', { token: refreshToken, token_type_hint: 'refresh_token' });
}
