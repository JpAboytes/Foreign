import { Redirect, Stack, useSegments } from 'expo-router';
import React from 'react';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import { colors } from '../../theme';
import { raitesEnabled } from '../../utils/features';

const RAITES_SCREENS = ['raites', 'raiteDetail', 'publishRaite', 'verifyUniversity'];

export default function ExtraLayout() {
  const segments = useSegments();
  // Con Raites apagado tampoco se llega por un enlace directo.
  if (!raitesEnabled() && RAITES_SCREENS.includes(segments[segments.length - 1])) {
    return <Redirect href="/(drawer)/(tabs)/feed" />;
  }

  return (
    <Stack
      screenOptions={{
        header: ({ options, navigation }) => (
          <ScreenHeader title={options.title ?? ''} onBack={navigation.goBack} />
        ),
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      {/* Asegúrate de que todas las pantallas bajo 'extra' estén definidas aquí */}
      {/* chat, questionDetail y answerDetail llevan su propio encabezado para que el teclado no tape el campo. */}
      <Stack.Screen name="messages" options={{ title: 'Mensajes' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notificaciones' }} />
      <Stack.Screen name="friendProfile" options={{ title: 'Perfil' }} />
      <Stack.Screen name="suggestions" options={{ title: 'Foráneos como tú' }} />
      <Stack.Screen name="chat" options={{ title: 'Chat', headerShown: false }} />
      <Stack.Screen name="createPost" options={{ title: 'Crear publicación' }} />
      <Stack.Screen name="editProfile" options={{ title: 'Editar perfil' }} />
      <Stack.Screen name="completeProfile" options={{ title: 'Completa tu perfil', headerShown: false }} />
      <Stack.Screen name="questionDetail" options={{ title: 'Pregunta', headerShown: false }} />
      <Stack.Screen name="answerDetail" options={{ title: 'Respuesta', headerShown: false }} />
      <Stack.Screen name="mentorList" options={{ title: 'Mentores' }} />
      <Stack.Screen name="friendRequest" options={{ title: 'Buscar amigos' }} />
      <Stack.Screen name="blockedUsers" options={{ title: 'Usuarios bloqueados' }} />
      <Stack.Screen name="raites" options={{ title: 'Raites' }} />
      <Stack.Screen name="raiteDetail" options={{ title: 'Raite', headerShown: false }} />
      <Stack.Screen name="publishRaite" options={{ title: 'Publicar raite' }} />
      <Stack.Screen name="verifyUniversity" options={{ title: 'Verifica tu correo' }} />
      {/* Si tienes más pantallas en 'extra', añádelas aquí */}

    </Stack>
  );
}