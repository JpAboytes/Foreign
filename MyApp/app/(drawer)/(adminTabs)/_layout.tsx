import { Stack } from "expo-router";
import { TouchableOpacity, Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation, DrawerActions } from "expo-router/react-navigation";
import * as Haptics from "expo-haptics";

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

    </Stack>
  );
}