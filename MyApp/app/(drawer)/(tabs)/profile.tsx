import React from 'react';
import { useNavigation, useRouter } from 'expo-router';
import { DrawerActions } from 'expo-router/react-navigation';
import { usePillTabBarHeight } from '../../../components/navigation/PillTabBar';
import ProfileView from '../../../components/profile/ProfileView';
import IconButton from '../../../components/ui/IconButton';
import { useNotifications } from '../../../context/NotificationContext';

/** Tu perfil. La portada llega hasta arriba, así que los botones del encabezado van encima. */
export default function ProfileScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const tabBarHeight = usePillTabBarHeight();
  const { hasUnread } = useNotifications();

  return (
    <ProfileView
      bottomSpace={tabBarHeight}
      left={
        <IconButton
          testID="drawer-open"
          icon="menu"
          variant="glass"
          accessibilityLabel="Abrir menú"
          onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
        />
      }
      actions={
        <>
          <IconButton
            testID="header-messages"
            icon="chatbubble-outline"
            variant="glass"
            accessibilityLabel="Mensajes"
            onPress={() => router.push('/extra/messages')}
          />
          <IconButton
            testID="header-notifications"
            icon="notifications-outline"
            variant="glass"
            badge={hasUnread}
            accessibilityLabel={hasUnread ? 'Notificaciones, tienes nuevas' : 'Notificaciones'}
            onPress={() => router.push('/extra/notifications')}
          />
        </>
      }
    />
  );
}
