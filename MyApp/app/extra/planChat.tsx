import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import MessageBubble from '../../components/chat/MessageBubble';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import LoadFailure from '../../components/common/LoadFailure';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import { whenPlansEnabled } from '../../components/plans/whenPlansEnabled';
import Notice from '../../components/ui/Notice';
import AppText from '../../components/ui/AppText';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import IconButton from '../../components/ui/IconButton';
import MessageBar from '../../components/ui/MessageBar';
import { useUser } from '../../context/UserContext';
import { useModeration } from '../../hooks/useModeration';
import { usePlanChat } from '../../hooks/usePlanChat';
import { logError } from '../../services/monitoring';
import {
  markPlanChatRead,
  MAX_MESSAGE,
  newPlanMessageId,
  sendPlanMessage,
  type PlanMessage,
} from '../../services/planChatService';
import { colors, spacing } from '../../theme';
import { clockTime, dayLabel, endsGroup, startsDay } from '../../utils/chatTime';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { formatPlanStart } from '../../utils/planDates';
import { attendeesLabel, isChatClosed } from '../../utils/planDetails';

const timed = (message: PlanMessage) => ({ from: message.sender.id, timestamp: message.timestamp });

function PlanChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { planId } = useLocalSearchParams<{ planId?: string }>();
  const { user } = useUser();
  const { chat, loading, error, reload, refresh, loadOlder } = usePlanChat(planId, user?.id);
  const { openReportMenu, confirmBlock } = useModeration(user?.id);
  const [input, setInput] = useState('');

  const plan = chat?.plan ?? null;
  const going = plan?.myStatus === 'going';
  // La lista va invertida para abrir en lo más nuevo: el índice 0 es el último mensaje.
  const newestFirst = useMemo(() => [...(chat?.messages ?? [])].reverse(), [chat]);
  const lastIncomingId = newestFirst.find((message) => message.sender.id !== user?.id)?.id;

  // Solo con el chat a la vista: también puede quedar debajo del plan o de un perfil.
  useFocusEffect(
    useCallback(() => {
      if (!planId || !going) return;
      markPlanChatRead(planId).catch((e) => logError('Error marcando el chat del plan como leído', e));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- se repite con cada mensaje que llega
    }, [planId, going, lastIncomingId]),
  );

  // Mensaje que no se pudo confirmar. Mandarlo otra vez igual reusa su id, para que no salga dos veces.
  const [unsent, setUnsent] = useState<{ id: string; text: string; planId: string } | null>(null);
  const latestMessages = useRef(newestFirst);
  latestMessages.current = newestFirst;

  // Sí había llegado y ya se ve en el chat: se quita del campo.
  useEffect(() => {
    if (!unsent || !newestFirst.some((m) => m.id === unsent.id)) return;
    setUnsent(null);
    setInput((current) => {
      if (current.trim() === unsent.text) return '';
      return current.startsWith(`${unsent.text}\n`) ? current.slice(unsent.text.length + 1) : current;
    });
  }, [newestFirst, unsent]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/extra/planes'));

  const send = async () => {
    const text = input.trim();
    if (!planId || !text) return;
    const messageId = unsent?.text === text && unsent.planId === planId ? unsent.id : newPlanMessageId();
    setInput('');
    setUnsent(null);
    try {
      await sendPlanMessage(planId, text, messageId);
    } catch (e) {
      if (latestMessages.current.some((m) => m.id === messageId)) return; // llegó; solo se perdió la respuesta
      setUnsent({ id: messageId, text, planId });
      // Si mientras tanto empezó a escribir otro mensaje, se queda junto al que no salió.
      setInput((current) => (current ? `${text}\n${current}` : text));
      if (e instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', e.message);
        return;
      }
      // Ya no va al plan o el chat cerró: al volver a leer, la pantalla lo dice.
      if ((e as { code?: string })?.code === '42501') {
        refresh();
        Alert.alert('No se pudo enviar', 'Este chat ya no acepta tus mensajes.');
        return;
      }
      logError('Error enviando mensaje al plan', e);
      Alert.alert('No se pudo enviar', 'Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  // Mantener presionado un mensaje ajeno: reportarlo o bloquear a quien lo escribió.
  const openMessageMenu = ({ id, sender }: PlanMessage) =>
    Alert.alert(
      `Mensaje de ${sender.name}`,
      '¿Qué quieres hacer?',
      [
        { text: 'Reportar mensaje', onPress: () => openReportMenu('plan_message', id, 'Reportar mensaje') },
        // Al bloquear, la base ya no entrega sus mensajes, y si organizaba el plan dejas de ir.
        { text: 'Bloquear usuario', style: 'destructive', onPress: () => confirmBlock(sender.id, sender.name, refresh) },
        { text: 'Cancelar', style: 'cancel' },
      ],
      { cancelable: true },
    );

  const renderItem = ({ item, index }: { item: PlanMessage; index: number }) => {
    const own = item.sender.id === user?.id;
    const previous = newestFirst[index + 1];
    const next = newestFirst[index - 1];
    const last = endsGroup(timed(item), next && timed(next));
    return (
      <MessageBubble
        text={item.text}
        own={own}
        day={startsDay(previous && timed(previous), timed(item)) ? dayLabel(item.timestamp) : undefined}
        time={last ? clockTime(item.timestamp) : undefined}
        author={
          own ? undefined : { ...item.sender, first: !previous || endsGroup(timed(previous), timed(item)), last }
        }
        onLongPress={own ? undefined : () => openMessageMenu(item)}
      />
    );
  };

  const renderBody = () => {
    if (loading) {
      return (
        <View style={styles.fill}>
          <CardListSkeleton testID="plan-chat-loading" label="Cargando mensajes" height={48} count={3} rounded="photo" />
        </View>
      );
    }
    if (error && !chat) {
      return (
        <View style={styles.fill} testID="plan-chat-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    if (!plan || !going) {
      return (
        <View style={[styles.fill, styles.centered]}>
          <EmptyState
            testID="plan-chat-no-access"
            icon={plan ? 'lock-closed-outline' : 'calendar-outline'}
            message={plan ? 'Este chat es solo para quienes van al plan.' : 'Este plan ya no está disponible.'}
            action={{ label: 'Ver planes', onPress: () => router.dismissTo('/extra/planes') }}
          />
        </View>
      );
    }
    const closed = isChatClosed(plan);
    return (
      <>
        {/* También si no cargaron los anteriores: volver a leer los pide. */}
        {!!error && (
          <View style={styles.failure}>
            <LoadFailure text="No pudimos actualizar el chat." onRetry={refresh} testID="plan-chat-stale" />
          </View>
        )}
        {newestFirst.length > 0 ? (
          <FlatList
            inverted
            data={newestFirst}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            onEndReached={loadOlder}
            keyboardShouldPersistTaps="handled"
            testID="plan-chat-list"
          />
        ) : (
          <View style={[styles.fill, styles.centered]}>
            <EmptyState
              testID="plan-chat-empty"
              icon="chatbubbles-outline"
              message={closed ? 'Nadie escribió en este chat.' : 'Aún no hay mensajes. Saluda y pónganse de acuerdo.'}
            />
          </View>
        )}
        {closed ? (
          <View style={[styles.closed, { paddingBottom: insets.bottom + spacing.md }]}>
            <Notice
              icon="lock-closed-outline"
              title="Este chat ya cerró"
              text="Puedes leerlo, pero no escribir."
              testID="plan-chat-closed"
            />
          </View>
        ) : (
          <MessageBar
            label="Mensaje"
            placeholder="Escribe un mensaje"
            value={input}
            onChangeText={setInput}
            onSend={send}
            sendLabel="Enviar"
            maxLength={MAX_MESSAGE}
            inputTestID="plan-chat-input"
            sendTestID="plan-chat-send"
            style={{ paddingBottom: insets.bottom + spacing.sm }}
          />
        )}
      </>
    );
  };

  const detail = plan && `${formatPlanStart(plan.startsAt, plan.startsTz)} · ${plan.status === 'cancelled' ? 'Cancelado' : attendeesLabel(plan)}`;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // Con el teclado abierto no hace falta el margen de la barra de gestos.
      keyboardVerticalOffset={-insets.bottom}
    >
      {plan && going ? (
        <ScreenHeader
          title={`Chat de ${plan.title}. ${detail}`}
          onBack={goBack}
          action={
            <IconButton
              icon="information-circle-outline"
              accessibilityLabel="Ver el plan"
              onPress={() => router.push({ pathname: '/extra/planDetail', params: { planId: plan.id } })}
              testID="plan-chat-info"
            />
          }
        >
          <AppText variant="headline" numberOfLines={1} style={styles.title}>
            {plan.title}
          </AppText>
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={styles.title}>
            {detail}
          </AppText>
        </ScreenHeader>
      ) : (
        <ScreenHeader title="Chat del plan" onBack={goBack} />
      )}
      <MaxWidthContainer style={styles.content}>{renderBody()}</MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

export default whenPlansEnabled(PlanChatScreen);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { maxWidth: 768 },
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center' },
  list: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  failure: { paddingHorizontal: spacing.lg },
  closed: { padding: spacing.md },
});
