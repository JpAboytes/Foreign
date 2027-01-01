import { useState, useEffect, useRef } from 'react';
import { Alert } from '../utils/alerts';
import { useRouter, useLocalSearchParams } from 'expo-router';
import type { LatLng } from 'react-native-maps';
import {
  acceptRaiteRequest,
  cancelRaiteRequest as cancelRaiteRequestService,
  getRaiteRequest,
  sendRaiteRequest as sendRaiteRequestService,
  subscribeToRaitesForMe,
  wasRaiteRequestSent,
} from '../services/raiteService';
import { useRaite } from '../context/RaiteContext';

import { logError } from '../services/monitoring';
export type FriendRaiteRequest = {
  friendId: string;
  friendName: string;
  to: LatLng;
};

const alertRequestGone = () =>
  Alert.alert('Solicitud no disponible', 'La cancelaron o ya la aceptaron.');

/** Acepta la solicitud; false si la cancelaron o la aceptó alguien más. */
const acceptOrFindMine = async (friendId: string, userId: string): Promise<boolean> => {
  try {
    await acceptRaiteRequest(friendId);
    return true;
  } catch (error) {
    // P0002: ya no está pendiente. Pudo aceptarla esta persona en un intento cuya respuesta se perdió.
    if ((error as { code?: string })?.code !== 'P0002') throw error;
    return (await getRaiteRequest(friendId))?.acceptedBy === userId;
  }
};

/** Flujo completo de "Pedir Raite" (enviar, cancelar, recibir y aceptar solicitudes). */
export function useRaiteFlow(
  currentUserId: string | null,
  userLocation: LatLng | null
) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { setHasActiveRaiteRequest } = useRaite();

  const [friendRaiteRequests, setFriendRaiteRequests] = useState<FriendRaiteRequest[]>([]);
  const [raiteAlertModalVisible, setRaiteAlertModalVisible] = useState(false);
  const [selectedFriendRaite, setSelectedFriendRaite] = useState<FriendRaiteRequest | null>(null);
  const [isRaiteActive, setIsRaiteActive] = useState(false);
  const [selectedRaitePlace, setSelectedRaitePlace] = useState<LatLng | null>(null);
  const [raiteConfirmModalVisible, setRaisteConfirmModalVisible] = useState(false);
  const [friendSelectionModalVisible, setFriendSelectionModalVisible] = useState(false);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  // Enviando o aceptando: un segundo toque mandaría dos veces los avisos.
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  // Lo que se mandó sin saber si llegó: mandarlo otra vez borra la solicitud, aunque ya la hayan aceptado, y repite los avisos.
  const unconfirmed = useRef<string | null>(null);
  const [raiteTimeoutId, setRaiteTimeoutId] = useState<number | null>(null);

  // Procesar parámetros cuando se llega desde una notificación
  useEffect(() => {
    if (params?.showRaiteRequest && params?.fromUserId) {
      const fromUserId = params.fromUserId as string;

      // Buscar la solicitud de raite del amigo
      getRaiteRequest(fromUserId)
        .then((request) => {
          if (request && request.status === 'pending') {
            setSelectedFriendRaite({
              friendId: request.requesterId,
              friendName: request.requesterName,
              to: request.to,
            });
            setRaiteAlertModalVisible(true);
          } else {
            alertRequestGone();
          }
        })
        .catch((error) => {
          logError('Error obteniendo solicitud de raite', error);
          Alert.alert('Error', 'No pudimos abrir la solicitud de raite. Revisa tu conexión e inténtalo de nuevo.');
        });
    }
    // `params` es un objeto nuevo en cada render; `openedAt` cambia con cada aviso que se toca, aunque sea del mismo amigo.
  }, [params?.showRaiteRequest, params?.fromUserId, params?.openedAt]);

  // Solicitudes de raite que me mandan mis amigos (en tiempo real)
  useEffect(() => {
    if (!currentUserId) return;
    return subscribeToRaitesForMe(currentUserId, (requests) => {
      setFriendRaiteRequests(
        requests.map((r) => ({ friendId: r.requesterId, friendName: r.requesterName, to: r.to }))
      );
    });
  }, [currentUserId]);

  useEffect(() => {
    setHasActiveRaiteRequest(friendRaiteRequests.length > 0);
  }, [friendRaiteRequests]);

  const sendRaiteRequestRealtime = async () => {
    const userId = currentUserId;
    if (!userId || !userLocation || !selectedRaitePlace || selectedFriends.length === 0) return;

    const sent = JSON.stringify([userId, selectedRaitePlace, [...selectedFriends].sort()]);
    try {
      const alreadySent =
        unconfirmed.current === sent && (await wasRaiteRequestSent(userId, selectedRaitePlace, selectedFriends));
      unconfirmed.current = sent;
      // Las notificaciones a cada amigo las crea un trigger en la base de datos.
      if (!alreadySent) await sendRaiteRequestService(userId, userLocation, selectedRaitePlace, selectedFriends);
      unconfirmed.current = null;
    } catch (error) {
      logError('Error al enviar solicitud de raite', error);
      throw error;
    }
  };

  const cancelRaiteRequestRealtime = async () => {
    const userId = currentUserId;
    if (!userId) return;
    await cancelRaiteRequestService(userId);
  };

  const handleMapPress = (e: any) => {
    const coordinate: LatLng = e.nativeEvent.coordinate;
    if (isRaiteActive) {
      setSelectedRaitePlace(coordinate);
      setRaisteConfirmModalVisible(true);
    }
  };

  const confirmRaiteRequest = () => {
    setRaisteConfirmModalVisible(false);
    setFriendSelectionModalVisible(true);
  };

  /** Cierra la confirmación sin tocar un raite que ya se haya mandado. */
  const closeRaiteConfirm = () => {
    setRaisteConfirmModalVisible(false);
    setSelectedRaitePlace(null);
  };

  const cancelRaiteRequest = async () => {
    try {
      await cancelRaiteRequestRealtime();
    } catch (error) {
      logError('Error cancelando raite', error);
    }

    setRaisteConfirmModalVisible(false);
    setSelectedRaitePlace(null);
  };

  const toggleFriendSelection = (friendId: string) => {
    setSelectedFriends((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const runOnce = async (operation: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await operation();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const sendRaiteRequest = () => runOnce(async () => {
    try {
      await sendRaiteRequestRealtime();
    } catch {
      // El destino y los amigos elegidos se quedan para volver a intentar.
      Alert.alert('No se pudo enviar', 'Revisa tu conexión e inténtalo de nuevo.');
      return;
    }

    Alert.alert('Solicitud enviada');
    setFriendSelectionModalVisible(false);
    setSelectedRaitePlace(null);
    setSelectedFriends([]);
    clearRaiteTimeout();
    setIsRaiteActive(false);
  });

  const clearRaiteTimeout = () => {
    if (raiteTimeoutId) clearTimeout(raiteTimeoutId);
    setRaiteTimeoutId(null);
  };

  const toggleRaiteMode = () => {
    setIsRaiteActive((prev) => {
      const newState = !prev;

      if (newState) {
        const timeoutId = setTimeout(() => {
          setIsRaiteActive(false);
          setSelectedRaitePlace(null);
          setRaisteConfirmModalVisible(false);
          setFriendSelectionModalVisible(false);
        }, 15 * 60 * 1000); // 15 minutos

        setRaiteTimeoutId(timeoutId as unknown as number);
      } else {
        clearRaiteTimeout();
        setSelectedFriends([]);

        setSelectedRaitePlace(null);
        setRaisteConfirmModalVisible(false);
        setFriendSelectionModalVisible(false);
      }

      return newState;
    });
  };

  // La pantalla Raites abre el mapa con `askRaite` para marcar el destino; cada toque trae un valor distinto.
  // Sin ubicación no se puede pedir, así que espera a que llegue.
  const askedAt = params?.askRaite as string | undefined;
  const startedAt = useRef<string | undefined>(undefined);
  const waitingForLocation = !!askedAt && !userLocation && startedAt.current !== askedAt;
  useEffect(() => {
    if (!askedAt || !userLocation || startedAt.current === askedAt) return;
    startedAt.current = askedAt;
    if (!isRaiteActive) toggleRaiteMode();
  }, [askedAt, userLocation]);

  const handleAcceptRaite = () => runOnce(async () => {
    if (!selectedFriendRaite || !currentUserId) return;

    try {
      if (!(await acceptOrFindMine(selectedFriendRaite.friendId, currentUserId))) {
        rejectRaiteAlert();
        alertRequestGone();
        return;
      }

      // Cerrar modal
      setRaiteAlertModalVisible(false);
      setSelectedFriendRaite(null);

      // Navegar al chat
      router.push(`/extra/chat?friendId=${selectedFriendRaite.friendId}&friendName=${encodeURIComponent(selectedFriendRaite.friendName)}`);
    } catch (error) {
      logError('Error al aceptar raite', error);
      Alert.alert('Error', 'No se pudo aceptar la solicitud.');
    }
  });

  const rejectRaiteAlert = () => {
    setRaiteAlertModalVisible(false);
    setSelectedFriendRaite(null);
  };

  const openFirstRequest = () => {
    setSelectedFriendRaite(friendRaiteRequests[0]);
    setRaiteAlertModalVisible(true);
  };

  return {
    friendRaiteRequests,
    raiteAlertModalVisible,
    setRaiteAlertModalVisible,
    selectedFriendRaite,
    isRaiteActive,
    busy,
    askedAt,
    waitingForLocation,
    selectedRaitePlace,
    raiteConfirmModalVisible,
    friendSelectionModalVisible,
    setFriendSelectionModalVisible,
    selectedFriends,
    handleMapPress,
    confirmRaiteRequest,
    cancelRaiteRequest,
    closeRaiteConfirm,
    toggleFriendSelection,
    sendRaiteRequest,
    toggleRaiteMode,
    handleAcceptRaite,
    rejectRaiteAlert,
    openFirstRequest,
  };
}
