import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  isPlanNotification,
  isRaiteTripNotification,
  personNotificationRoute,
  planNotificationPath,
  universityNotificationPath,
} from '../../utils/notificationText';
import * as Haptics from 'expo-haptics';
import { Alert } from '../../utils/alerts';
import { useNotifications } from '../../context/NotificationContext';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import NotificationRow from '../../components/notifications/NotificationRow';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { colors, spacing } from '../../theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const { notifications, messageNotifications, hasUnread, loading: notificationsLoading, error, reload, markAllAsRead, fetchNotifications, markAsRead } = useNotifications();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Combinar notificaciones y mensajes no leídos
  const allNotifications = [...messageNotifications.map(msg => ({
    type: 'message' as const,
    ...msg
  })), ...notifications];

  // Ordenar por fecha (más recientes primero)
  allNotifications.sort((a, b) => b.timestamp - a.timestamp);

  // Al volver de un perfil o de un chat pudo haber bloqueado a alguien: sus avisos ya no salen.
  useFocusEffect(
    useCallback(() => {
      void fetchNotifications();
    }, [fetchNotifications])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  };

  const handleNotificationPress = (item: any) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // Sin esperar: con mala señal, el toque no abría nada hasta que contestaba el servidor.
    // Los mensajes se marcan al abrir el chat.
    if (item.type !== 'message' && item.id) void markAsRead(item.id);
    
    const personRoute = personNotificationRoute(item.type, item.fromUserId);
    if (personRoute) {
      router.push(personRoute);
    } else if (item.type === 'message') {
      // Navegar al chat
      router.push({
        pathname: '/extra/chat',
        params: { 
          friendId: item.userId,
          friendName: item.userName || 'Usuario',
          friendPhotoURL: item.userPhoto || '',
        }
      });
    } else if (item.type.startsWith('post_')) {
      // Navegar al post
      router.push({
        pathname: '/extra/post',
        params: { id: item.contentId }
      });
    } else if (item.type.startsWith('forum_question_')) {
      // Navegar a la pregunta del foro
      router.push({
        pathname: '/extra/questionDetail',
        params: { questionId: item.contentId }
      });
    } else if (item.type.startsWith('forum_answer_')) {
      // Navegar a la respuesta dentro de la pregunta
      router.push({
        pathname: '/extra/questionDetail',
        params: { 
          questionId: item.relatedContentId,
          scrollToAnswerId: item.contentId
        }
      });
    } else if (item.type === 'report_created') {
      // Aviso a administradores: cola de moderación
      router.push('/(drawer)/(adminTabs)/reports' as any);
    } else if (item.type === 'university_request') {
      router.push('/(drawer)/(adminTabs)/universities');
    } else if (isRaiteTripNotification(item.type)) {
      router.push({ pathname: '/extra/raiteDetail', params: { raiteId: item.contentId } });
    } else if (isPlanNotification(item.type)) {
      router.push({ pathname: planNotificationPath(item.type), params: { planId: item.contentId } });
    } else if (item.type === 'university_approved') {
      // Las pestañas ya están abiertas debajo.
      router.dismissTo('/(drawer)/(tabs)/profile');
    } else if (universityNotificationPath(item.type)) {
      router.push(universityNotificationPath(item.type)!);
    } else if (item.type === 'raite_request') {
      // Regresar al mapa que ya está abierto y mostrar la solicitud de raite
      router.dismissTo({
        pathname: '/(drawer)/(tabs)/map',
        params: { 
          showRaiteRequest: item.contentId,
          fromUserId: item.fromUserId,
          openedAt: String(Date.now()),
        }
      });
    }
  };

  const handleMarkAllAsRead = async () => {
    setLoading(true);
    const saved = await markAllAsRead();
    setLoading(false);
    if (!saved) {
      Alert.alert('Error', 'No pudimos marcar tus notificaciones como leídas. Intenta de nuevo.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const renderContent = () => {
    if (notificationsLoading && !refreshing && allNotifications.length === 0) {
      return <CardListSkeleton testID="notifications-loading" label="Cargando notificaciones" height={104} />;
    }
    if (error && allNotifications.length === 0) {
      return (
        <View style={styles.container} testID="notifications-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    return (
      <FlatList
        data={allNotifications}
        keyExtractor={(item: any) => (item.type === 'message' ? `message-${item.chatId}` : `notification-${item.id}`)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        renderItem={({ item }) => <NotificationRow item={item} onPress={() => handleNotificationPress(item)} />}
        ListEmptyComponent={
          <EmptyState testID="notifications-empty" icon="notifications-outline" message="No tienes notificaciones." />
        }
      />
    );
  };

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        {hasUnread && (
          <View style={styles.actions}>
            <Button
              title="Marcar todo como leído"
              variant="secondary"
              icon="checkmark-done"
              loading={loading}
              onPress={handleMarkAllAsRead}
            />
          </View>
        )}
        {renderContent()}
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  actions: { alignItems: 'flex-end', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  list: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl },
});
