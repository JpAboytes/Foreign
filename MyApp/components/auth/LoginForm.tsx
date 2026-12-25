import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import * as AppleAuthentication from 'expo-apple-authentication';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Field from '../ui/Field';
import TextLink from '../ui/TextLink';

interface LoginFormProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onGoogleLogin: () => void;
  onAppleLogin: () => Promise<void>;
  isLoading: boolean;
  googleEnabled: boolean;
  appleEnabled: boolean;
  // Envía el correo de recuperación; si falta, no se muestra el enlace.
  onResetPassword?: (email: string) => Promise<void>;
}

export default function LoginForm({
  onLogin,
  onGoogleLogin,
  onAppleLogin,
  isLoading,
  googleEnabled,
  appleEnabled,
  onResetPassword,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleSendReset = async () => {
    const trimmed = email.trim();
    if (!trimmed.includes('@')) {
      Alert.alert('Correo inválido', 'Introduce un correo válido.');
      return;
    }
    if (!onResetPassword || resetSending) return;
    setResetSending(true);
    try {
      await onResetPassword(trimmed);
      setResetSent(true);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo enviar el enlace.');
    } finally {
      setResetSending(false);
    }
  };

  const closeReset = () => {
    setResetMode(false);
    setResetSent(false);
  };

  const handleLogin = () => {
    const trimmed = email.trim(); // el autocompletado del teclado suele dejar un espacio al final
    if (!trimmed.includes('@') || password.length < 6) {
      Alert.alert('Revisa tus datos', 'Introduce un correo válido y una contraseña de al menos 6 caracteres.');
      return;
    }
    
    onLogin(trimmed, password);
  };
  
  if (resetMode) {
    return (
      <View style={styles.form} testID="login-reset-form">
        <AppText variant="headline" accessibilityRole="header" style={styles.center}>
          Restablecer contraseña
        </AppText>
        <Field
          testID="login-reset-email"
          label="Correo electrónico para restablecer la contraseña"
          hideLabel
          placeholder="Correo electrónico"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        {resetSent && (
          <AppText variant="detail" accessibilityRole="alert" testID="login-reset-success" style={styles.center}>
            Si hay una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.
          </AppText>
        )}
        <Button
          testID="login-reset-submit"
          title="Enviar enlace"
          size="large"
          loading={resetSending}
          onPress={handleSendReset}
        />
        <TextLink testID="login-reset-back" title="Volver a iniciar sesión" onPress={closeReset} />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <Field
        testID="login-email"
        label="Correo electrónico"
        hideLabel
        placeholder="Correo electrónico"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field
        testID="login-password"
        label="Contraseña"
        hideLabel
        placeholder="Contraseña"
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoComplete="current-password"
        secureTextEntry
      />

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <Button testID="login-submit" title="Entrar" size="large" onPress={handleLogin} />
          {onResetPassword && (
            <TextLink
              testID="login-forgot-password"
              title="¿Olvidaste tu contraseña?"
              onPress={() => setResetMode(true)}
            />
          )}
          {appleEnabled && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={BUTTON_HEIGHT / 2}
              style={styles.apple}
              onPress={onAppleLogin}
            />
          )}
          {googleEnabled && (
            <Button
              title="Continuar con Google"
              variant="secondary"
              size="large"
              icon="logo-google"
              onPress={onGoogleLogin}
            />
          )}
        </>
      )}
    </View>
  );
}

const BUTTON_HEIGHT = 56;

const styles = StyleSheet.create({
  form: { gap: spacing.md, padding: spacing.lg },
  center: { textAlign: 'center' },
  loader: { marginVertical: spacing.lg },
  apple: { alignSelf: 'stretch', height: BUTTON_HEIGHT },
});
