import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Drawer } from 'expo-router/drawer';
import { View, Text, Pressable, StyleSheet, TouchableOpacity, Switch } from "react-native";
import { Image } from "expo-image";
import { useRouter, useNavigation } from "expo-router";
import { DrawerActions } from "expo-router/react-navigation";
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform } from "react-native";
import { useUser } from '../../context/UserContext';
import { logout } from '../../services/auth';
import { raitesEnabled } from '../../utils/features';
import { useCompleteProfilePrompt } from '../../hooks/useCompleteProfilePrompt';

import { logError } from '../../services/monitoring';
const CustomDrawerButton = () => {
  const navigation = useNavigation();

  const openDrawer = () => {
    navigation.dispatch(DrawerActions.openDrawer());
  };

  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir menú" 
      testID="drawer-open"
      style={{ padding: 4, marginRight: Platform.OS === "ios" ? 0 : 12, backgroundColor: "#f5f5f5", borderRadius: 50 }}
      onPress={openDrawer}
    >
      <MaterialCommunityIcons name="menu" size={24} color="#333" />
    </TouchableOpacity>
  );
};

const customTitles: Record<string, string> = {
  contact: "Contacto",
  faq: "Preguntas Frecuentes",
  about: "Sobre Nosotros",
};

export default function DrawerLayout() {
  const { user, userProfile } = useUser();
  const userId = user?.id ?? null;
  const isAdmin = !!userProfile?.isAdmin;
  useCompleteProfilePrompt();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {userId && (
        <Drawer
          screenOptions={({ route }) => ({
            headerShown: Object.keys(customTitles).includes(route.name),
            title: customTitles[route.name] || route.name,
            headerLeft: () => (
              <View style={{ flexDirection: "row", alignItems: "center", marginLeft: 10 }}>
                <CustomDrawerButton />
              </View>
            ),
          })}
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

type MenuItem = { title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; path: string };

function CustomDrawerContent({ isAdmin, isGuest }: { isAdmin: boolean; isGuest: boolean }) {
  const router = useRouter();
  const [isDarkMode, setIsDarkMode] = useState(false);

  const handleLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await logout();
      router.replace("/login");
    } catch (error) {
      logError('Error al cerrar sesión', error);
    }
  };

  const toggleTheme = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsDarkMode(previousState => !previousState);
  };

  // Igual que foro y mentores: no aparece para cuentas anónimas.
  const roomiesItem: MenuItem[] = isGuest
    ? []
    : [{ title: "Roomies y vivienda", icon: "bed", path: '/extra/roomies' }];
  const raitesItem: MenuItem[] =
    raitesEnabled() && !isGuest ? [{ title: "Raites", icon: "car", path: '/extra/raites' }] : [];

  const menuItems: MenuItem[] = [
    { title: "Perfil", icon: "account", path: '/(tabs)/profile' },
    { title: "Mensajes", icon: "message", path: '/extra/messages' }, 
    ...roomiesItem,
    ...raitesItem,
    { title: "Solicitudes de amistad", icon: "account-plus", path: '/extra/friendRequest' },
    { title: "Configuración", icon: "cog", path: '/settings' },  // Esta línea debe apuntar a '/settings'
  ];

  const menuItemsAdmin: MenuItem[] = [
    { title: "Perfil", icon: "account", path: '/(tabs)/profile' },
    { title: "Mensajes", icon: "message", path: '/extra/messages' }, 
    ...roomiesItem,
    ...raitesItem,
    { title: "Solicitudes de amistad", icon: "account-plus", path: '/extra/friendRequest' },
    { title: "Configuración", icon: "cog", path: '/settings' },  // Esta línea debe apuntar a '/settings'
    { title: "Panel de administración", icon: "powershell", path: '/(adminTabs)' },
  ];

  return (
    <View style={styles.drawerContainer}>
      <View style={styles.titleContainer}>
        <View style={styles.headerContainer}>
        <Image cachePolicy="memory-disk" transition={200} 
  source={require('../../assets/images/logo.png.jpeg')} 
  style={styles.logoImage}
/>
          <Text style={styles.titleText}>Foreign</Text>
        </View>

        {!isAdmin ? (
          <View>
            <View style={styles.divider} />
            {menuItems.map((item, index) => (
              <View key={index}>
                <TouchableOpacity accessibilityRole="button" 
                  testID={`drawer-item-${item.path.split('/').pop()}`}
                  style={styles.menuItemContainer}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push(item.path as any);
                  }}
                >
                  <MaterialCommunityIcons name={item.icon} size={24} color="#8B5CF6" />
                  <Text style={styles.drawerItem}>{item.title}</Text>
                </TouchableOpacity>
                <View style={styles.dividerItems} />
              </View>
            ))}
          </View>
        ) : 
        (
          <View>
            <View style={styles.divider} />
            {menuItemsAdmin.map((item, index) => (
              <View key={index}>
                <TouchableOpacity accessibilityRole="button" 
                  testID={`drawer-item-${item.path.split('/').pop()}`}
                  style={styles.menuItemContainer}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push(item.path as any);
                  }}
                >
                  <MaterialCommunityIcons name={item.icon} size={24} color="#8B5CF6" />
                  <Text style={styles.drawerItem}>{item.title}</Text>
                </TouchableOpacity>
                <View style={styles.dividerItems} />
              </View>
            ))}
          </View>
        )}
      </View>

      <Pressable accessibilityRole="button"
        testID="drawer-logout"
        onPress={handleLogout}
        style={({ pressed }) => [styles.logoutButton, pressed ? styles.logoutButtonPressed : {}]}
      >
        <MaterialCommunityIcons name='logout' size={20} color="white" />
        <Text style={styles.logoutText}>Cerrar Sesión</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  drawerContainer: {
    flex: 1,
    padding: 24,
    justifyContent: "space-between",
    backgroundColor: "#333333",
  },
  titleContainer: {
    marginTop: 40,
  },
  headerContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  titleText: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#8B5CF6",
    marginLeft: 0,
  },
  divider: {
    height: 1,
    backgroundColor: "#333",
    marginVertical: 15,
  },
  dividerItems: {
    height: 1,
    backgroundColor: "#333",
    marginVertical: 15,
  },
  themeContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  themeTextContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  themeText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "white",
    marginLeft: 15,
  },
  menuItemContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 8,
  },
  drawerItem: {
    fontSize: 16,
    fontWeight: "bold",
    color: "white",
    marginLeft: 15,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#EF4444",
    justifyContent: "center",
  },
  logoutButtonPressed: {
    backgroundColor: "#B91C1C",
  },
  logoutText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  logoImage: {
    width: 50,   // tamaño de la imagen
    height: 50,
    marginRight: 8,  // separación entre la imagen y el texto "Foreign"
    borderRadius: 8, // opcional, si quieres que esté redondeada
  },  
});

