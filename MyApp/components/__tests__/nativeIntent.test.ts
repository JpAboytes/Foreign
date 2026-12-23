import { redirectSystemPath } from '../../app/+native-intent';

describe('enlaces que llegan a la app', () => {
  it('ignora el regreso de Google; si la app arranca con él, abre el inicio', () => {
    const path = 'mx.foreign.app:/oauthredirect?code=1&state=2';
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
  });

  it('deja pasar los enlaces de correo', () => {
    for (const path of ['foreign://auth-callback#access_token=a', 'foreign://reset-password?code=1']) {
      expect(redirectSystemPath({ path, initial: false })).toBe(path);
    }
  });
});
