import { useState } from 'react';
import { ScrollView, StyleSheet, Pressable, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Drawer } from 'expo-router/drawer';
import { Redirect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import { useUser } from '../../context/UserContext';
import { useCompleteProfilePrompt } from '../../hooks/useCompleteProfilePrompt';
import { logout } from '../../services/auth';
import { colors, radius, spacing } from '../../theme';
import { plansEnabled, raitesEnabled } from '../../utils/features';

type MenuItem = { title: string; icon: keyof typeof Ionicons.glyphMap; path: string };

const ADMIN_ITEM: MenuItem = { title: 'Panel de administración', icon: 'construct-outline', path: '/(adminTabs)' };

// Igual que foro y mentores: roomies y raites no aparecen para cuentas anónimas.
const menuFor = (isGuest: boolean, isAdmin: boolean): MenuItem[] => [
  { title: 'Perfil', icon: 'person-outline', path: '/(tabs)/profile' },
  ...(!isGuest && plansEnabled() ? [{ title: 'Planes', icon: 'calendar-outline', path: '/extra/planes' } as const] : []),
  { title: 'Mensajes', icon: 'chatbubble-outline', path: '/extra/messages' },
  ...(isGuest ? [] : [{ title: 'Roomies y vivienda', icon: 'bed-outline', path: '/extra/roomies' } as const]),
  ...(!isGuest && raitesEnabled() ? [{ title: 'Raites', icon: 'car-outline', path: '/extra/raites' } as const] : []),
  { title: 'Solicitudes de amistad', icon: 'person-add-outline', path: '/extra/friendRequest' },
  { title: 'Configuración', icon: 'settings-outline', path: '/settings' },
  ...(isAdmin ? [ADMIN_ITEM] : []),
];

export default function DrawerLayout() {
  const { user, userProfile, loading } = useUser();
  const userId = user?.id ?? null;
  const isAdmin = !!userProfile?.isAdmin;
  useCompleteProfilePrompt();

  // También cuando la sesión termina sola (p. ej. al salir desde otro teléfono): sin esto quedaba la pantalla vacía.
  if (!userId && !loading) return <Redirect href="/login" />;

  return (
    <GestureHandlerRootView style={styles.root}>
      {userId && (
        <Drawer
          screenOptions={{ headerShown: false, drawerStyle: styles.drawer }}
          drawerContent={() => <CustomDrawerContent isAdmin={isAdmin} isGuest={!!user?.is_anonymous} />}
        >
          {/* Expo Router 58 solo muestra las pantallas declaradas en el layout. */}
          <Drawer.Screen name="index" />
          <Drawer.Screen name="(tabs)" />
          <Drawer.Screen name="(adminTabs)" />
          <Drawer.Screen name="settings/index" />
        </Drawer>
      )}
    </GestureHandlerRootView>
  );
}

function CustomDrawerContent({ isAdmin, isGuest }: { isAdmin: boolean; isGuest: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const items = menuFor(isGuest, isAdmin);
  const [leaving, setLeaving] = useState(false);

  const open = (path: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(path as any);
  };

  const handleLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLeaving(true);
    try {
      // Al terminar la sesión, el layout manda al login.
      await logout();
    } catch (error) {
      setLeaving(false);
      Alert.alert('No se pudo cerrar sesión', (error as Error).message);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <View style={styles.brand}>
        <Image
          cachePolicy="memory-disk"
          transition={200}
          source={require('../../assets/images/logo.png.jpeg')}
          style={styles.logo}
        />
        <AppText variant="title">Foreign</AppText>
      </View>

      <View style={styles.menu}>
        {items.map(({ title, icon, path }) => (
          <Pressable
            key={path}
            testID={`drawer-item-${path.split('/').pop()}`}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={() => open(path)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Ionicons name={icon} size={24} color={colors.primary} />
            <AppText style={styles.itemText}>{title}</AppText>
          </Pressable>
        ))}
      </View>

      <Button
        testID="drawer-logout"
        title="Cerrar sesión"
        icon="log-out-outline"
        variant="secondary"
        loading={leaving}
        onPress={handleLogout}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  drawer: { backgroundColor: colors.background },
  content: { flexGrow: 1, gap: spacing.xl, paddingHorizontal: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  logo: { width: 48, height: 48, borderRadius: radius.small },
  menu: { flexGrow: 1, gap: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.photo,
  },
  pressed: { backgroundColor: colors.surface },
  itemText: { flex: 1 },
});
