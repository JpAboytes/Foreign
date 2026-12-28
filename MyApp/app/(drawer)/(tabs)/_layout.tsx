import { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { subscribeToAuthChanges } from '../../../services/auth';
import { useNavigation, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { DrawerActions } from 'expo-router/react-navigation';
import { useUser } from '../../../context/UserContext';
import PillTabBar from '../../../components/navigation/PillTabBar';
import TabHeader from '../../../components/navigation/TabHeader';
import IconButton from '../../../components/ui/IconButton';
import { HomeChromeProvider, useHomeChrome } from '../../../context/HomeChromeContext';
import { useCampus } from '../../../hooks/useCampus';
import { longDate } from '../../../utils/itinerary';
import { useNotifications } from '../../../context/NotificationContext';

export default function TabLayout() {
  return (
    <HomeChromeProvider>
      <TabsWithChrome />
    </HomeChromeProvider>
  );
}

function TabsWithChrome() {
  const [isAnonymous, setIsAnonymous] = useState<boolean | null>(null);
  const navigation = useNavigation();
  const { target, scrolled } = useHomeChrome();
  const router = useRouter();
  const { userProfile } = useUser();
  const city = useCampus(userProfile?.campusId)?.city;
  // hasUnread cubre notificaciones y mensajes de chat sin leer (Realtime en NotificationContext)
  const { notifications, hasUnread: hasUnreadNotifications } = useNotifications();
  
  // Verificar si hay solicitudes de raite no leídas
  const hasUnreadRaiteRequests = notifications.some(
    notif => notif.type === 'raite_request' && !notif.read
  );

  const openDrawer = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.dispatch(DrawerActions.openDrawer());
  };

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((user) => {
      if (user) {
        setIsAnonymous(!!user.is_anonymous);
      }
    });
    return () => unsubscribe();
  }, []);

  if (isAnonymous === null) return null;

  const navigateToNotifications = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/extra/notifications');
  };

  return (
    <Tabs
      tabBar={(props) => (
        <PillTabBar
          {...props}
          glass={props.state.routes[props.state.index].name === 'feed' ? { target } : undefined}
          action={
            props.state.routes[props.state.index].name === 'feed' && (
              <IconButton
                testID="feed-create-post"
                icon="add"
                variant="light"
                size={64}
                accessibilityLabel="Crear postal"
                onPress={() => router.push('/extra/createPost')}
              />
            )
          }
        />
      )}
      screenOptions={({ route }) => ({
        header: ({ options }) => (
          <TabHeader
            title={route.name === 'feed' ? (city ? `Tu día en ${city}` : 'Tu día') : options.title ?? route.name}
            subtitle={route.name === 'feed' && !scrolled ? longDate() : undefined}
            floating={route.name === 'feed' ? { target } : undefined}
            profile={userProfile}
            hasUnread={hasUnreadNotifications}
            onOpenMessages={() => router.push('/extra/messages')}
            onOpenNotifications={navigateToNotifications}
            onOpenMenu={openDrawer}
          />
        ),
      })}
    >
      <Tabs.Screen 
        name="feed" 
        options={{
          title: 'Inicio',
          // Las fotos pasan por detrás del encabezado y de la barra.
          headerTransparent: true,
          tabBarStyle: { position: 'absolute' },
          tabBarButtonTestID: 'tab-feed',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} color={color as string} size={size} />
          ),
        }}
      />

      <Tabs.Screen 
        name="map" 
        options={{
          title: 'Mapa',
          // El mapa y la portada del perfil pasan por detrás de la barra.
          tabBarStyle: { position: 'absolute' },
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'map' : 'map-outline'} color={color as string} size={size} />
          ),
          tabBarBadge: hasUnreadRaiteRequests ? '!' : undefined,
        }}
      />


      <Tabs.Screen 
        name="mentor" 
        options={{
          title: 'Mentor',
          href: isAnonymous ? null : undefined,
          tabBarIcon: isAnonymous
            ? () => null
            : ({ color, size, focused }) => (
                <Ionicons name={focused ? 'people' : 'people-outline'} color={color as string} size={size} />
              ),
        }}
      />

      <Tabs.Screen 
        name="forum" 
        options={{
          title: 'Foro',
          tabBarButtonTestID: 'tab-forum',
          href: isAnonymous ? null : undefined,
          tabBarIcon: isAnonymous
            ? () => null
            : ({ color, size, focused }) => (
                <Ionicons name={focused ? 'chatbubble' : 'chatbubble-outline'} color={color as string} size={size} />
              ),
        }}
      />

      <Tabs.Screen 
        name="profile" 
        options={{
          title: 'Perfil',
          headerShown: false,
          tabBarStyle: { position: 'absolute' },
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} color={color as string} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}

