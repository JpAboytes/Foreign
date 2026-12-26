import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../theme';
import { formatTimeAgo } from '../../utils/formatters';
import {
  isPlanNotification,
  isPlanSystemNotification,
  isRaiteSystemNotification,
  isRaiteTripNotification,
  isUniversityNotification,
  notificationText,
} from '../../utils/notificationText';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';

const iconFor = (type: string): React.ComponentProps<typeof Ionicons>['name'] => {
  if (type === 'message') return 'chatbubble';
  if (type.endsWith('_like')) return 'heart';
  if (type.endsWith('_comment')) return 'chatbox';
  if (type.startsWith('friend_')) return 'people';
  if (type === 'raite_request' || type === 'raite_accepted' || isRaiteTripNotification(type)) return 'car';
  if (isPlanNotification(type)) return 'calendar';
  if (isUniversityNotification(type)) return 'school';
  if (type === 'report_created') return 'flag';
  return 'notifications';
};

const detailFor = (item: any): string | undefined => {
  if (item.type === 'message') return 'Abre el chat para ver el mensaje.';
  if (item.type.startsWith('post_')) return 'Tu publicación ha recibido una interacción.';
  if (item.type.startsWith('forum_')) return 'Tu pregunta ha recibido una respuesta.';
  if (item.type === 'friend_request') return 'Toca para ver su perfil y contestarle.';
  if (item.type === 'raite_accepted') return 'Toca para ponerse de acuerdo por chat.';
  if (item.type === 'raite_request' || item.type === 'report_created') return item.contentText;
  // El título ya dice que hay que revisarla: aquí solo va cuál es.
  if (item.type === 'university_request') return item.contentText?.replace(/^Solicitud por revisar: /, '');
  return undefined;
};

type Props = {
  /** Aviso del sistema o mensajes sin leer, como los entrega `useNotifications`. */
  item: any;
  onPress: () => void;
};

export default function NotificationRow({ item, onPress }: Props) {
  const { name, action } = notificationText(item);
  const detail = detailFor(item);
  const unread = item.type === 'message' || !item.read;
  // Cancelaciones, cambios y recordatorios no son de nadie en particular: van con la inicial de Foreign.
  const system =
    isRaiteSystemNotification(item.type) || isPlanSystemNotification(item.type) || isUniversityNotification(item.type);
  const fromPerson = !system && (isRaiteTripNotification(item.type) || isPlanNotification(item.type));
  const photo = system ? undefined : item.type === 'message' ? item.userPhoto : item.fromUserPhoto;
  const avatarName = name ?? (fromPerson ? item.fromUserName : 'Foreign');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, unread && styles.unread, pressed && styles.pressed]}
    >
      <View>
        <Avatar name={avatarName} photo={photo || undefined} size={48} />
        <View style={styles.icon}>
          <Ionicons name={iconFor(item.type)} size={14} color={colors.onLight} />
        </View>
      </View>
      <View style={styles.texts}>
        <AppText variant="detail">
          {!!name && <AppText variant="label">{name} </AppText>}
          {action}
        </AppText>
        {!!detail && (
          <AppText variant="caption" color={colors.textMuted}>
            {detail}
          </AppText>
        )}
        <AppText variant="caption" color={colors.textMuted}>
          {formatTimeAgo(item.timestamp)}
        </AppText>
      </View>
      {unread && <View accessible accessibilityLabel="Sin leer" style={styles.dot} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  unread: { backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.75 },
  icon: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  texts: { flex: 1, gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.primary },
});
