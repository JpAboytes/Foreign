import React, { useState, useEffect, useRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import LoginForm from '../components/auth/LoginForm';
import SignupForm from '../components/auth/SignupForm';
import TermsGate from '../components/auth/TermsGate';
import {
  GOOGLE_CONFIG,
  TERMS_VERSION,
  isAppleSignInAvailable,
  isNativeGoogleSignInAvailable,
  resetPassword,
  usesNativeGoogleSignIn,
} from '../services/auth';
import { useAuth } from '../hooks/useAuth';
import { UserProfile } from '../services/userService';

import { logError } from '../services/monitoring';
import AppText from '../components/ui/AppText';
import Photo from '../components/ui/Photo';
import Segmented from '../components/ui/Segmented';
import { colors, spacing } from '../theme';

const TABS = [
  { value: 'login', label: 'Iniciar sesión', testID: 'auth-tab-login' },
  { value: 'signup', label: 'Registrarme', testID: 'auth-tab-signup' },
] as const;

// Cierra el flujo OAuth cuando regresas a la app
WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('login');
  // Cambia al crear la cuenta, para dejar vacío el formulario de registro.
  const [signupFormKey, setSignupFormKey] = useState(0);
  const [authState, authActions] = useAuth();
  const router = useRouter();
  
  // Config para Google Auth
  const [appleEnabled, setAppleEnabled] = useState(false);

  useEffect(() => {
    isAppleSignInAvailable().then(setAppleEnabled);
  }, []);

  // En Android se usa el selector nativo; este flujo por navegador es solo para iOS.
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_CONFIG.webClientId,
    iosClientId: GOOGLE_CONFIG.iosClientId,
    scopes: ['profile', 'email'],
  });
  
  const googleEnabled = usesNativeGoogleSignIn()
    ? isNativeGoogleSignInAvailable()
    : !!request && !!GOOGLE_CONFIG.webClientId;

  // Manejar respuesta de Google Auth
  useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      if (id_token) {
        authActions.loginWithGoogle(id_token, request?.nonce);
      }
    }
  }, [response]);
  
  // Con una petición en curso no se cambia de pestaña: quitaría el formulario con lo escrito.
  const changeTab = (tab: 'login' | 'signup') => {
    if (!authState.isLoading) setActiveTab(tab);
  };

  // Manejo de inicio de sesión con email
  const handleEmailLogin = async (email: string, password: string) => {
    await authActions.login(email, password);
  };
  
  // Manejo de inicio de sesión con Apple
  const handleAppleLogin = async () => {
    await authActions.loginWithApple();
  };
  
  // Manejo de inicio de sesión con Google
  const handleGoogleLogin = () => {
    if (usesNativeGoogleSignIn()) {
      authActions.loginWithGoogleNative();
    } else {
      promptAsync();
    }
  };
  
  // Manejo de registro
  const handleSignup = async (
    email: string, 
    password: string, 
    profileData: Partial<UserProfile>,
    acceptedTerms: boolean
  ) => {
    try {
      // La foto se sube después de crear la cuenta, en la carpeta del usuario.
      const created = await authActions.signup(email, password, profileData, acceptedTerms);
      if (created) setSignupFormKey((key) => key + 1);
    } catch (error) {
      logError('Error en registro', error);
    }
  };
  
  // Sesión iniciada pero sin aceptar la versión vigente de los términos (Google/Apple o cuenta previa).
  const needsTerms =
    !!authState.user &&
    !!authState.userProfile &&
    (!authState.userProfile.termsAcceptedAt || authState.userProfile.termsVersion !== TERMS_VERSION);

  // Solo al abrir, mientras se revisa si ya hay sesión. Al entrar o registrarse el formulario no se quita:
  // si fallaba, se perdía todo lo escrito.
  const opened = useRef(false);
  if (!authState.isLoading) opened.current = true;

  if (!opened.current && !needsTerms) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText>Cargando...</AppText>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Photo source={require('../assets/images/img4.jpg')} shade rounded="none" style={styles.photo}>
          <View style={styles.welcome}>
            <AppText variant="display" accessibilityRole="header">
              Foreign
            </AppText>
            <AppText>Lejos de casa, cerca de los tuyos</AppText>
          </View>
        </Photo>
        <View style={styles.form}>
          {needsTerms ? (
            <TermsGate
              isLoading={authState.isLoading}
              onAccept={authActions.acceptTerms}
              onDecline={authActions.logout}
            />
          ) : (
            <>
              <View style={styles.tabs}>
                <Segmented options={TABS} value={activeTab} onChange={changeTab} />
              </View>

              {activeTab === 'login' ? (
                <LoginForm
                  onLogin={handleEmailLogin}
                  onGoogleLogin={handleGoogleLogin}
                  onAppleLogin={handleAppleLogin}
                  isLoading={authState.isLoading}
                  googleEnabled={googleEnabled}
                  appleEnabled={appleEnabled}
                  onResetPassword={resetPassword}
                />
              ) : (
                <SignupForm
                  key={signupFormKey}
                  onSignup={handleSignup}
                  onGoogleSignup={handleGoogleLogin}
                  onAppleSignup={handleAppleLogin}
                  isLoading={authState.isLoading}
                  googleEnabled={googleEnabled}
                  appleEnabled={appleEnabled}
                />
              )}
            </>
          )}
        </View>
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
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  scroll: { flexGrow: 1 },
  photo: { minHeight: 300, justifyContent: 'flex-end' },
  welcome: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  form: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: spacing.xxl },
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
});
