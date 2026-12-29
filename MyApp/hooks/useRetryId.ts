import { useCallback, useRef } from 'react';
import * as Crypto from 'expo-crypto';

/**
 * Id creado en el teléfono para publicar sin duplicar. `idFor` da el mismo id mientras la clave sea la del último
 * intento sin confirmar: si se cortó la red, pudo haber llegado. La clave lleva quién, dónde y qué se manda.
 */
export function useRetryId() {
  const attempt = useRef<{ key: string; id: string } | null>(null);

  const idFor = useCallback((...parts: string[]) => {
    const key = JSON.stringify(parts);
    if (attempt.current?.key !== key) attempt.current = { key, id: Crypto.randomUUID() };
    return attempt.current.id;
  }, []);

  // Tras el éxito: mandar otra vez lo mismo a propósito ya es otra publicación.
  const clear = useCallback(() => {
    attempt.current = null;
  }, []);

  return { idFor, clear };
}
