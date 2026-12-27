// app/auth-callback.tsx
// Destino del enlace de confirmación de correo: establece la sesión y entra a la app.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import ErrorState from '../components/common/ErrorState';
import { createSessionFromUrl } from '../services/auth';
import { logError } from '../services/monitoring';
import AppText from '../components/ui/AppText';
import { colors, spacing } from '../theme';

// Espera al URL entrante antes de decidir que el enlace no llegó.
const URL_WAIT_MS = 2500;

export default function AuthCallbackScreen() {
  const router = useRouter();
  // useURL no ve el enlace si la app ya estaba abierta: llega antes de que se monte esta pantalla.
  const url = Linking.useLinkingURL();
  const handledUrl = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const goToLogin = useCallback(() => router.replace('/login'), [router]);

  useEffect(() => {
    if (!url) {
      const timer = setTimeout(
        () => setError('Abre el enlace de confirmación desde tu correo.'),
        URL_WAIT_MS
      );
      return () => clearTimeout(timer);
    }
    if (handledUrl.current === url) return;
    handledUrl.current = url;
    let cancelled = false;
    (async () => {
      try {
        await createSessionFromUrl(url);
        if (!cancelled) router.replace('/(drawer)');
      } catch (e) {
        logError('Error al confirmar el correo', e);
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo confirmar el correo.');
      }
    })();
    return () => {
      cancelled = true;
      // Permite reintentar si el efecto se reinicia (p. ej. modo estricto).
      handledUrl.current = null;
    };
  }, [url, router]);

  if (error) {
    return (
      <View style={styles.container} testID="auth-callback-error">
        <ErrorState message={error} onRetry={goToLogin} retryLabel="Ir a iniciar sesión" />
      </View>
    );
  }

  return (
    <View style={[styles.container, styles.loading]} testID="auth-callback-loading">
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText>Confirmando tu correo...</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loading: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
});
