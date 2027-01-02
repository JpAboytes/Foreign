import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { getUserProfile, type UserProfile } from '../../services/userService';
import {
  sendMessage,
  getOrCreateDirectSession,
  markMessagesAsRead,
  newMessageId,
  MAX_MESSAGE,
  RealtimeChatMessage,
} from '../../services/chatService';
import { excludeBlocked } from '../../services/moderationService';
import { markChatNotificationsRead } from '../../services/notificationService';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { useModeration } from '../../hooks/useModeration';
import { useBlockedIds } from '../../hooks/useBlockedIds';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import LoadFailure from '../../components/common/LoadFailure';
import { useDirectChat } from '../../hooks/useDirectChat';
import { logError } from '../../services/monitoring';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import MessageBubble from '../../components/chat/MessageBubble';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import MessageBar from '../../components/ui/MessageBar';
import Person from '../../components/ui/Person';
import { clockTime, dayLabel, endsGroup, startsDay } from '../../utils/chatTime';
import { colors, spacing } from '../../theme';

export default function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // `draft` deja escrito un mensaje sin enviarlo (p. ej. desde un anuncio de roomies).
  const { friendId, friendName, draft } = useLocalSearchParams<{ friendId: string; friendName?: string; draft?: string }>();
  const [{ user: currentUser, isLoading: authLoading }] = useAuth();
  const [input, setInput] = useState(draft ?? '');
  const [friend, setFriend] = useState<UserProfile | null>(null);
  // Sesión y mensajes en tiempo real (el servicio cierra el canal en el cleanup)
  const { sessionId, setSessionId, messages, loading, error, reload, loadOlder } = useDirectChat(
    currentUser?.id,
    friendId,
    authLoading
  );
  const { blockedIds, addBlocked } = useBlockedIds(currentUser?.id);
  const { openReportMenu, confirmBlock } = useModeration(currentUser?.id);

  // Foto del amigo, y su nombre: al abrir el chat desde un push solo llega el id.
  useEffect(() => {
    if (!friendId) return;
    getUserProfile(friendId)
      .then((profile) => setFriend(profile))
      .catch((error) => logError('Error obteniendo el perfil del chat', error));
  }, [friendId]);
  const name = friendName || friend?.name;

  // Mensaje que no se pudo confirmar. Mandarlo otra vez igual reusa su id, para que no salga dos veces.
  const [unsent, setUnsent] = useState<{ id: string; text: string; friendId: string } | null>(null);
  const latestMessages = useRef(messages);
  latestMessages.current = messages;

  // Sí había llegado y ya se ve en el chat: se quita del campo.
  useEffect(() => {
    if (!unsent || !messages.some((m) => m.id === unsent.id)) return;
    setUnsent(null);
    setInput((current) => {
      if (current.trim() === unsent.text) return '';
      return current.startsWith(`${unsent.text}\n`) ? current.slice(unsent.text.length + 1) : current;
    });
  }, [messages, unsent]);

  const handleSend = async () => {
    const text = input.trim();
    if (!currentUser || !friendId || !text) return;
    const messageId = unsent?.text === text && unsent.friendId === friendId ? unsent.id : newMessageId();
    setInput('');
    setUnsent(null);
    try {
      const id = sessionId ?? (await getOrCreateDirectSession(currentUser.id, friendId));
      if (!sessionId) setSessionId(id);
      await sendMessage(id, currentUser.id, text, messageId);
    } catch (error) {
      logError('Error enviando mensaje', error);
      if (latestMessages.current.some((m) => m.id === messageId)) return; // llegó; solo se perdió la respuesta
      setUnsent({ id: messageId, text, friendId });
      // Si mientras tanto empezó a escribir otro mensaje, se queda junto al que no salió.
      setInput((current) => (current ? `${text}\n${current}` : text));
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      // 42501: la RLS rechazó el mensaje (hay un bloqueo entre los dos usuarios).
      const blocked = (error as { code?: string })?.code === '42501';
      Alert.alert(
        'No se pudo enviar',
        blocked
          ? 'No puedes enviar mensajes a este usuario.'
          : 'Revisa tu conexión e inténtalo de nuevo.'
      );
    }
  };

  // Mantener presionado un mensaje ajeno: reportar o bloquear al autor (nunca en mensajes propios)
  const openMessageMenu = (message: RealtimeChatMessage) =>
    Alert.alert('Mensaje', '¿Qué quieres hacer?', [
      { text: 'Reportar mensaje', onPress: () => openReportMenu('message', message.id, 'Reportar mensaje') },
      { text: 'Bloquear usuario', style: 'destructive', onPress: () => confirmBlock(message.from, name, addBlocked) },
      { text: 'Cancelar', style: 'cancel' },
    ]);

  // Mensajes únicos (el servicio ya los entrega en orden cronológico)
  const uniqueMessages = useMemo(() => {
    const seen = new Set<string>();
    return excludeBlocked(messages, blockedIds, (m) => m.from).filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [messages, blockedIds]);

  // Marcar como leídos los mensajes del amigo (y sus notificaciones) cuando llegan. Solo con el chat a la vista: al tocar
  // el aviso de otra persona, este queda abierto debajo y lo que llegara se daba por leído sin haberse visto.
  const currentUserId = currentUser?.id;
  const lastIncomingId = uniqueMessages.filter(m => m.from !== currentUserId).at(-1)?.id;
  useFocusEffect(
    useCallback(() => {
      if (!sessionId || !currentUserId || !lastIncomingId) return;
      markMessagesAsRead(sessionId, currentUserId).catch(() => {});
      markChatNotificationsRead(currentUserId, sessionId).catch(() => {});
    }, [sessionId, currentUserId, lastIncomingId])
  );

  // La lista va invertida para abrir en lo más nuevo: el índice 0 es el último mensaje.
  const newestFirst = useMemo(() => [...uniqueMessages].reverse(), [uniqueMessages]);

  const renderItem = ({ item, index }: { item: RealtimeChatMessage; index: number }) => {
    const own = item.from === currentUser?.id;
    return (
      <MessageBubble
        text={item.text}
        own={own}
        day={startsDay(newestFirst[index + 1], item) ? dayLabel(item.timestamp) : undefined}
        time={endsGroup(item, newestFirst[index - 1]) ? clockTime(item.timestamp) : undefined}
        onLongPress={own ? undefined : () => openMessageMenu(item)}
      />
    );
  };

  const renderMessages = () => {
    if (newestFirst.length > 0) {
      return (
        <>
          {/* También si no cargaron los anteriores: volver a leer los pide. */}
          {!!error && (
            <View style={styles.failure}>
              <LoadFailure text="No pudimos actualizar el chat." onRetry={reload} testID="chat-stale" />
            </View>
          )}
          <FlatList
            inverted
            data={newestFirst}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            onEndReached={loadOlder}
            keyboardShouldPersistTaps="handled"
            testID="chat-list"
          />
        </>
      );
    }
    if (loading) {
      return (
        <View style={styles.state}>
          <CardListSkeleton testID="chat-loading" label="Cargando mensajes" height={48} count={3} rounded="photo" />
        </View>
      );
    }
    return error ? (
      <View style={styles.state} testID="chat-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    ) : (
      <View style={[styles.state, styles.centered]}>
        <EmptyState
          testID="chat-empty"
          icon="chatbubbles-outline"
          message={
            draft
              ? 'El mensaje ya está escrito. Cámbialo si quieres y mándalo cuando estés listo.'
              : 'Aún no hay mensajes'
          }
        />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // Con el teclado abierto no hace falta el margen de la barra de gestos.
      keyboardVerticalOffset={-insets.bottom}
    >
      <ScreenHeader title={name || 'Chat'} onBack={router.back}>
        <Person name={name || 'Chat'} photo={friend?.photo} />
      </ScreenHeader>
      <MaxWidthContainer style={{ maxWidth: 768 }}>
        {renderMessages()}
        <MessageBar
          label="Mensaje"
          placeholder="Escribe un mensaje"
          value={input}
          onChangeText={setInput}
          onSend={handleSend}
          sendLabel="Enviar"
          maxLength={MAX_MESSAGE}
          inputTestID="chat-input"
          sendTestID="chat-send"
          style={{ paddingBottom: insets.bottom + spacing.sm }}
        />
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  state: { flex: 1 },
  failure: { paddingHorizontal: spacing.lg },
  centered: { justifyContent: 'center' },
});
