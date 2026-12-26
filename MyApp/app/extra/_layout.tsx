import { Stack } from 'expo-router';
import React from 'react';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import { colors } from '../../theme';

export default function ExtraLayout() {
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
      {/* Las pantallas con campo de texto abajo llevan su propio encabezado para que el teclado no tape el campo. */}
      <Stack.Screen name="messages" options={{ title: 'Mensajes' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notificaciones' }} />
      <Stack.Screen name="friendProfile" options={{ title: 'Perfil', headerShown: false }} />
      <Stack.Screen name="suggestions" options={{ title: 'Foráneos como tú' }} />
      <Stack.Screen name="chat" options={{ title: 'Chat', headerShown: false }} />
      <Stack.Screen name="createPost" options={{ title: 'Nueva postal', headerShown: false }} />
      <Stack.Screen name="post" options={{ title: 'Postal', headerShown: false }} />
      <Stack.Screen name="completeProfile" options={{ title: 'Completa tu perfil', headerShown: false }} />
      <Stack.Screen name="questionDetail" options={{ title: 'Pregunta', headerShown: false }} />
      <Stack.Screen name="newQuestion" options={{ title: 'Nueva pregunta', headerShown: false }} />
      <Stack.Screen name="answerDetail" options={{ title: 'Respuesta', headerShown: false }} />
      <Stack.Screen name="mentorList" options={{ title: 'Mentores' }} />
      <Stack.Screen name="friendRequest" options={{ title: 'Buscar amigos' }} />
      <Stack.Screen name="blockedUsers" options={{ title: 'Usuarios bloqueados' }} />
      <Stack.Screen name="roomies" options={{ title: 'Roomies' }} />
      <Stack.Screen name="roomieDetail" options={{ title: 'Publicación', headerShown: false }} />
      <Stack.Screen name="publishRoomie" options={({ route }) => ({
        title: (route.params as { listingId?: string } | undefined)?.listingId ? 'Editar publicación' : 'Nueva publicación',
      })} />
      <Stack.Screen name="myRoomies" options={{ title: 'Mis anuncios' }} />
      <Stack.Screen name="roomieHabits" options={{ title: 'Mis hábitos' }} />
      <Stack.Screen name="raites" options={{ title: 'Raites' }} />
      <Stack.Screen name="raiteDetail" options={{ title: 'Raite', headerShown: false }} />
      <Stack.Screen name="publishRaite" options={{ title: 'Publicar raite' }} />
      <Stack.Screen name="verifyUniversity" options={{ title: 'Verifica tu correo' }} />
      <Stack.Screen name="requestUniversity" options={{ title: 'Solicitar universidad' }} />
      <Stack.Screen name="universityRequest" options={{ title: 'Tu solicitud' }} />
      <Stack.Screen name="planes" options={{ title: 'Planes' }} />
      <Stack.Screen name="planDetail" options={{ title: 'Plan', headerShown: false }} />
      <Stack.Screen name="planChat" options={{ title: 'Chat del plan', headerShown: false }} />
      <Stack.Screen name="publishPlan" options={({ route }) => ({
        title: (route.params as { planId?: string } | undefined)?.planId ? 'Editar plan' : 'Armar plan',
      })} />
      {/* Si tienes más pantallas en 'extra', añádelas aquí */}

    </Stack>
  );
}