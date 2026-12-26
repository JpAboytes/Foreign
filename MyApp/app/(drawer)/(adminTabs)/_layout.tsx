import { Stack } from "expo-router";
import { TouchableOpacity, Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation, DrawerActions } from "expo-router/react-navigation";
import * as Haptics from "expo-haptics";
import ScreenHeader from "../../../components/navigation/ScreenHeader";
import { colors } from "../../../theme";

/** Pantallas del panel que ya usan el diseño de la app. */
const redesigned = (title: string) => ({
  title,
  header: ({ options, navigation }: { options: { title?: string }; navigation: { goBack: () => void } }) => (
    <ScreenHeader title={options.title ?? ""} onBack={navigation.goBack} />
  ),
  contentStyle: { backgroundColor: colors.background },
});

export default function StackHome() {
  const navigation = useNavigation();
  const openDrawer = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.dispatch(DrawerActions.openDrawer());
  };

  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: "#1e1e1e",
        },
        headerTintColor: "#fff",
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerTitle: "Panel de administración",
          headerLeft: () => (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir menú"
              onPress={openDrawer}
              style={{
                padding: 4,
                marginRight: Platform.OS === "ios" ? 0 : 12,
                backgroundColor: "#1e1e1e",
                borderRadius: 50,
              }}
            >
              <MaterialCommunityIcons name="menu" size={24} color="#fff" />
            </TouchableOpacity>
          ),
        }}
      />

      <Stack.Screen
        name="manageUsers"
        options={{
          headerTitle: "Gestión de usuarios",
        }}
      />

      <Stack.Screen
        name="manageMentors"
        options={{
          headerTitle: "Gestión de mentores",
        }}
      />
      <Stack.Screen
        name="addMentor"
        options={{
          headerTitle: "Agregar mentor",
        }}
      />
      <Stack.Screen
        name="editItem"
        options={{
          headerTitle: "Editar",
        }}
      />
      <Stack.Screen
        name="reports"
        options={{
          headerTitle: "Reportes",
        }}
      />
      <Stack.Screen name="universities" options={redesigned("Universidades")} />
      <Stack.Screen name="activateUniversity" options={redesigned("Activar universidad")} />
      <Stack.Screen name="joinUniversity" options={redesigned("Unir solicitudes")} />
      <Stack.Screen name="universityDetail" options={redesigned("Universidad")} />

    </Stack>
  );
}