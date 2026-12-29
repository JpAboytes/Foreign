import { useRef, useState } from 'react';
import { logError } from '../services/monitoring';
import { Alert } from '../utils/alerts';
import { ObjectionableContentError } from '../utils/contentFilter';
import { useRetryId } from './useRetryId';

/**
 * Campo para contestar en el foro: respuestas y comentarios.
 * Envía una sola vez aunque se toque dos veces; si falla, avisa y regresa el texto al campo.
 * `target` dice quién contesta y a qué: reintentar ahí lo mismo le pasa a `send` el mismo id.
 */
export function useForumReply(
  target: string[],
  send: (text: string, id: string) => Promise<unknown>,
  onSent: () => unknown
) {
  const [text, setText] = useState('');
  const sending = useRef(false);
  const retry = useRetryId();

  const submit = async () => {
    const reply = text.trim();
    if (!reply || sending.current) return;
    sending.current = true;
    setText('');
    try {
      await send(reply, retry.idFor(...target, reply));
      retry.clear();
    } catch (e) {
      // Si mientras tanto empezó a escribir otra cosa, se queda junto a lo que no salió.
      setText((current) => (current ? `${reply}\n${current}` : reply));
      if (e instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', e.message);
        return;
      }
      logError('Error al contestar en el foro', e);
      Alert.alert('No se pudo enviar', 'Revisa tu conexión e inténtalo de nuevo.');
      return;
    } finally {
      sending.current = false;
    }
    await onSent();
  };

  return { text, setText, submit };
}
