// app/reset-password.tsx
// Destino del enlace de recuperación: establece la sesión y pide la contraseña nueva.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import ErrorState from '../components/common/ErrorState';
import { MIN_PASSWORD_LENGTH, createSessionFromUrl, updatePassword } from '../services/auth';
import { logError } from '../services/monitoring';
import AppText from '../components/ui/AppText';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import { colors, spacing } from '../theme';

// Espera al URL entrante antes de decidir que el enlace no llegó.
const URL_WAIT_MS = 2500;

type Phase = 'verifying' | 'form' | 'invalid';

export default function ResetPasswordScreen() {
  const router = useRouter();
  // useURL no ve el enlace si la app ya estaba abierta: llega antes de que se monte esta pantalla.
  const url = Linking.useLinkingURL();
  const handledUrl = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>('verifying');
  const [linkError, setLinkError] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const goToLogin = useCallback(() => router.replace('/login'), [router]);

  useEffect(() => {
    if (!url) {
      const timer = setTimeout(() => {
        setLinkError('Abre el enlace de recuperación desde tu correo.');
        setPhase('invalid');
      }, URL_WAIT_MS);
      return () => clearTimeout(timer);
    }
    if (handledUrl.current === url) return;
    handledUrl.current = url;
    let cancelled = false;
    (async () => {
      try {
        const type = await createSessionFromUrl(url);
        if (cancelled) return;
        if (type !== 'recovery') {
          // Un enlace que no es de recuperación solo inicia sesión.
          router.replace('/(drawer)');
          return;
        }
        setPhase('form');
      } catch (e) {
        logError('Error al validar el enlace de recuperación', e);
        if (cancelled) return;
        setLinkError(e instanceof Error ? e.message : 'El enlace no es válido o ya expiró.');
        setPhase('invalid');
      }
    })();
    return () => {
      cancelled = true;
      handledUrl.current = null;
    };
  }, [url, router]);

  const handleSave = async () => {
    if (saving) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await updatePassword(password);
      router.replace('/(drawer)');
    } catch (e) {
      logError('Error al actualizar la contraseña', e);
      setFormError(e instanceof Error ? e.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'verifying') {
    return (
      <View style={styles.loading} testID="reset-password-loading">
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText>Validando tu enlace...</AppText>
      </View>
    );
  }

  if (phase === 'invalid') {
    return (
      <View style={styles.container} testID="reset-password-error">
        <ErrorState message={linkError} onRetry={goToLogin} retryLabel="Ir a iniciar sesión" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="reset-password-form"
    >
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <AppText variant="title" accessibilityRole="header" style={styles.center}>
          Nueva contraseña
        </AppText>
        <Field
          label="Contraseña nueva"
          hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
          editable={!saving}
          testID="reset-password-input"
        />
        <Field
          label="Confirmar contraseña nueva"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={confirm}
          onChangeText={setConfirm}
          editable={!saving}
          testID="reset-password-confirm"
        />
        {formError && (
          <AppText
            variant="detail"
            color={colors.pink}
            accessibilityRole="alert"
            testID="reset-password-form-error"
            style={styles.center}
          >
            {formError}
          </AppText>
        )}
        <Button
          title="Guardar contraseña"
          size="large"
          loading={saving}
          onPress={handleSave}
          testID="reset-password-submit"
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    backgroundColor: colors.background,
  },
  form: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  center: { textAlign: 'center' },
});
