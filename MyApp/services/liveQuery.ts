import { supabase } from './supabase/client';
import { logError } from './monitoring';

type LiveTable = 'messages' | 'plan_messages' | 'raite_requests';

// Suscribe a los cambios de una tabla (RLS limita los eventos a lo que me toca ver) y devuelve
// la función que cierra el canal.
// Realtime no reenvía lo ocurrido sin conexión: `onChange` también corre en cada (re)unión.
const subscribe = (name: string, onChange: () => void, table: LiveTable, filter?: string): (() => void) => {
  const channel = supabase
    .channel(`${name}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) },
      onChange
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange();
    });
  return () => {
    supabase.removeChannel(channel);
  };
};

// Carga inicial + recarga ante cada cambio; devuelve la función que la cancela (úsala en el cleanup).
// Ignora respuestas viejas y todo lo posterior a cancelar.
export const liveQuery = <T>(
  name: string,
  load: () => Promise<T>,
  callback: (value: T) => void,
  filter?: string,
  onError?: (error: unknown) => void,
  table: LiveTable = 'messages'
): (() => void) => {
  let active = true;
  let requested = 0; // última petición lanzada
  let applied = 0; // petición más nueva cuyo resultado ya se entregó
  const run = async () => {
    if (!active) return;
    const request = ++requested;
    try {
      const value = await load();
      // Se entrega aunque haya otra en vuelo, salvo que una más nueva ya haya llegado.
      if (!active || request < applied) return;
      applied = request;
      callback(value);
    } catch (error) {
      logError(`Error cargando ${name}`, error);
      // Solo se muestra el error de la última petición.
      if (active && request === requested) onError?.(error);
    }
  };
  const unsubscribe = subscribe(name, run, table, filter);
  run();
  return () => {
    if (!active) return;
    active = false;
    unsubscribe();
  };
};
