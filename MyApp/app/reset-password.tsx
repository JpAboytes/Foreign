// app/reset-password.tsx
// Destino del enlace de recuperación: establece la sesión y pide la contraseña nueva.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import ErrorState from '../components/common/ErrorState';
import { MIN_PASSWORD_LENGTH, createSessionFromUrl, updatePassword } from '../services/auth';
import { logError } from '../services/monitoring';

// Espera al URL entrante antes de decidir que el enlace no llegó.
const URL_WAIT_MS = 2500;

type Phase = 'verifying' | 'form' | 'invalid';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const url = Linking.useURL();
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
      <View style={styles.center} testID="reset-password-loading">
        <ActivityIndicator size="large" color="#b388ff" />
        <Text style={styles.text}>Validando tu enlace...</Text>
      </View>
    );
  }

  if (phase === 'invalid') {
    return (
      <View style={styles.flex} testID="reset-password-error">
        <ErrorState message={linkError} onRetry={goToLogin} retryLabel="Ir a iniciar sesión" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.center}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="reset-password-form"
    >
      <Text style={styles.title} accessibilityRole="header">Nueva contraseña</Text>
      <TextInput
        style={styles.input}
        placeholder="Contraseña nueva"
        placeholderTextColor="#888"
        secureTextEntry
        autoCapitalize="none"
        value={password}
        onChangeText={setPassword}
        editable={!saving}
        accessibilityLabel="Contraseña nueva"
        testID="reset-password-input"
      />
      <TextInput
        style={styles.input}
        placeholder="Confirmar contraseña"
        placeholderTextColor="#888"
        secureTextEntry
        autoCapitalize="none"
        value={confirm}
        onChangeText={setConfirm}
        editable={!saving}
        accessibilityLabel="Confirmar contraseña nueva"
        testID="reset-password-confirm"
      />
      {formError && (
        <Text style={styles.error} accessibilityRole="alert" testID="reset-password-form-error">
          {formError}
        </Text>
      )}
      <TouchableOpacity
        style={[styles.button, saving && styles.buttonDisabled]}
        onPress={handleSave}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel="Guardar contraseña nueva"
        accessibilityState={{ disabled: saving, busy: saving }}
        testID="reset-password-submit"
      >
        {saving ? (
          <ActivityIndicator color="#000" />
        ) : (
          <Text style={styles.buttonText}>Guardar contraseña</Text>
        )}
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#121212' },
  center: {
    flex: 1,
    backgroundColor: '#121212',
    justifyContent: 'center',
    alignItems: 'stretch',
    padding: 24,
  },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 24, textAlign: 'center' },
  text: { color: '#fff', fontSize: 16, marginTop: 16, textAlign: 'center' },
  input: {
    backgroundColor: '#1e1e1e',
    color: '#fff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  error: { color: '#ff6b6b', fontSize: 14, marginBottom: 12, textAlign: 'center' },
  button: {
    backgroundColor: '#b388ff',
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#000', fontSize: 16, fontWeight: '600' },
});
