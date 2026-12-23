import type { NativeIntent } from 'expo-router';

/**
 * En Android, el regreso de Google (mx.foreign.app:/oauthredirect) llega también al router. Lo atiende
 * expo-web-browser: aquí se ignora para que no abra «Esta pantalla no existe» encima del login.
 */
export const redirectSystemPath: NonNullable<NativeIntent['redirectSystemPath']> = ({ path, initial }) => {
  if (!/(^|[:/])oauthredirect([/?#]|$)/.test(path)) return path;
  return initial ? '/' : null;
};
