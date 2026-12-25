import { useEffect, useState } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { logError } from '../services/monitoring';
import { getInitialPushRoute, subscribeToPushEvents } from '../services/pushService';

type Props = {
  userId: string | null;
  onReceived: () => void;
};

// La entrada, y el regreso del login de Google en Android. Se compara el segmento y no la ruta: el inicio de
// los administradores también es «/».
const ENTRY_SEGMENTS = [undefined, 'index', 'login', 'oauthredirect'];

/** Abre la pantalla de la notificación que se tocó, con la app abierta, en segundo plano o cerrada. */
export default function PushNavigation({ userId, onReceived }: Props) {
  const router = useRouter();
  const segments = useSegments() as string[];
  const atEntry = ENTRY_SEGMENTS.includes(segments[0]);
  const [route, setRoute] = useState<Awaited<ReturnType<typeof getInitialPushRoute>>>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    getInitialPushRoute()
      .then((initial) => {
        if (active && initial) setRoute(initial);
      })
      .catch((error) => logError('Error al leer la notificación inicial', error));
    const unsubscribe = subscribeToPushEvents({ onReceived, onOpened: setRoute });
    return () => {
      active = false;
      unsubscribe();
      setRoute(null);
    };
  }, [userId, onReceived]);

  // Se espera a que la entrada mande al inicio (y, si faltan, a que se acepten los términos): abierta antes,
  // «Regresar» llevaba al login con la sesión iniciada.
  useEffect(() => {
    if (!userId || !route || atEntry) return;
    setRoute(null);
    router.push(route as any);
  }, [userId, route, atEntry, router]);

  return null;
}
