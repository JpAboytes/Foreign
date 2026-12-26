import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import type { AuthError, User } from '@supabase/supabase-js';
import { supabase } from './supabase/client';
import GoogleSignIn from '../modules/google-sign-in/src/GoogleSignInModule';
import { unregisterPushToken } from './pushService';
import { assertCleanContent } from '../utils/contentFilter';

import { logError, logWarning } from './monitoring';
export type AuthUser = User;

// Datos de perfil que se guardan en los metadatos del registro; el trigger
// handle_new_user los copia a public.profiles.
export interface SignupProfileData {
  name?: string;
  university?: string;
  origin?: string;
  campus_id?: string;
  origin_state?: string;
  interests?: string[];
  // Versión de los términos aceptada; el trigger handle_new_user pone la fecha en el servidor.
  terms_version?: string;
}

// Versión vigente de los Términos y Condiciones (EULA); súbela al cambiar docs/web/terminos.html
// para volver a pedir la aceptación.
export const TERMS_VERSION = '2026-12-26';

// URL pública de los términos; se define en .env / variables de EAS.
export const TERMS_URL =
  process.env.EXPO_PUBLIC_TERMS_URL || 'https://jpaboytes.github.io/Foreign/terminos/';

// URL pública de la política de privacidad; se define en .env / variables de EAS.
export const PRIVACY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_URL || 'https://jpaboytes.github.io/Foreign/privacidad/';

export interface SignupResult {
  user: AuthUser | null;
  // true cuando el proyecto exige confirmar el correo: no hay sesión hasta confirmarlo.
  needsEmailConfirmation: boolean;
}

// Client IDs de OAuth de Google; se definen en .env / variables de EAS. El de Android no va aquí:
// Google reconoce la app por su paquete y SHA-1, dados de alta en Google Cloud.
export const GOOGLE_CONFIG = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
};

const authErrorMessages: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Confirma tu correo antes de iniciar sesión.',
  user_already_exists: 'Ya existe una cuenta con ese correo.',
  weak_password: 'La contraseña es demasiado débil.',
  over_email_send_rate_limit: 'Demasiados intentos. Espera unos minutos.',
  otp_expired: 'El enlace expiró o ya se usó. Solicita uno nuevo.',
  same_password: 'La contraseña nueva debe ser distinta a la anterior.',
  session_not_found: 'Tu sesión expiró. Solicita un nuevo enlace.',
};

// Longitud mínima de contraseña (misma regla que LoginForm y SignupForm).
export const MIN_PASSWORD_LENGTH = 6;

// Rutas a las que regresan los enlaces de los correos. Deben estar en
// additional_redirect_urls de Supabase (foreign://** y exp://** en local).
export const getResetPasswordRedirectUrl = (): string => Linking.createURL('reset-password');
export const getAuthCallbackUrl = (): string => Linking.createURL('auth-callback');

// Verdadero entre abrir un enlace de recuperación y guardar la contraseña nueva; evita que
// el listener de sesión mande al usuario al inicio antes de que la cambie.
let passwordRecoveryPending = false;
export const isPasswordRecoveryPending = (): boolean => passwordRecoveryPending;

const toError = (error: AuthError | Error, fallback: string): Error => {
  const code = 'code' in error ? error.code : undefined;
  return new Error((code && authErrorMessages[code]) || error.message || fallback);
};

// Iniciar sesión con correo electrónico y contraseña
export const loginWithEmail = async (email: string, password: string): Promise<AuthUser> => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toError(error, 'Error al iniciar sesión');
  return data.user;
};

// Crear un nuevo usuario con correo electrónico y contraseña
export const registerWithEmail = async (
  email: string,
  password: string,
  profileData: SignupProfileData = {},
  acceptedTerms = false
): Promise<SignupResult> => {
  if (!acceptedTerms) {
    throw new Error('Debes aceptar los Términos y Condiciones para crear tu cuenta.');
  }
  assertCleanContent(profileData.name);
  assertCleanContent(profileData.origin);
  assertCleanContent(profileData.university);
  (profileData.interests ?? []).forEach((interest) => assertCleanContent(interest));
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { ...profileData, terms_version: TERMS_VERSION },
      emailRedirectTo: getAuthCallbackUrl(),
    },
  });
  if (error) throw toError(error, 'Error al registrar usuario');
  return { user: data.user, needsEmailConfirmation: !data.session };
};

// Iniciar sesión con el id_token que devuelve expo-auth-session (Google)
export const signInWithGoogle = async (idToken: string, nonce?: string): Promise<AuthUser> => {
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
    nonce,
  });
  if (error) throw toError(error, 'Error al iniciar sesión con Google');
  return data.user;
};

// En Android el acceso con Google es nativo (Credential Manager): Google ya no admite volver a la app
// desde el navegador con un esquema propio.
export const usesNativeGoogleSignIn = (): boolean => Platform.OS === 'android';

export const isNativeGoogleSignInAvailable = (): boolean =>
  usesNativeGoogleSignIn() && !!GoogleSignIn && !!GOOGLE_CONFIG.webClientId;

const googleErrorMessages: Record<string, string> = {
  ERR_GOOGLE_NO_ACCOUNT: 'No encontramos una cuenta de Google en este teléfono. Agrégala en Ajustes e inténtalo de nuevo.',
  ERR_GOOGLE_CONFIG: 'El acceso con Google no está disponible en esta versión de la app. Entra con tu correo.',
};

// Iniciar sesión con Google en Android. Devuelve null si el usuario cancela.
export const signInWithGoogleNative = async (): Promise<AuthUser | null> => {
  if (!GoogleSignIn) throw new Error(googleErrorMessages.ERR_GOOGLE_CONFIG);
  // Google recibe el nonce hasheado y Supabase el original para verificar el token.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let idToken: string;
  try {
    idToken = await GoogleSignIn.signInAsync(GOOGLE_CONFIG.webClientId, hashedNonce);
  } catch (error: any) {
    if (error?.code === 'ERR_GOOGLE_CANCELED') return null;
    logError('Error en el acceso nativo con Google', error);
    throw new Error(googleErrorMessages[error?.code] ?? 'No pudimos entrar con Google. Inténtalo de nuevo.');
  }
  return signInWithGoogle(idToken, rawNonce);
};

export const isAppleSignInAvailable = async (): Promise<boolean> =>
  Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());

// Iniciar sesión con Apple. Devuelve null si el usuario cancela.
export const signInWithApple = async (): Promise<AuthUser | null> => {
  // Apple recibe el nonce hasheado y Supabase el original para verificar el token.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error: any) {
    if (error?.code === 'ERR_REQUEST_CANCELED') return null;
    throw toError(error, 'Error al iniciar sesión con Apple');
  }

  if (!credential.identityToken) {
    throw new Error('Apple no devolvió un token de identidad');
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw toError(error, 'Error al iniciar sesión con Apple');

  // Apple solo manda el nombre la primera vez; el token no lo incluye.
  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(' ');
  if (fullName) {
    await supabase.auth.updateUser({ data: { full_name: fullName } });
    await supabase.from('profiles').update({ name: fullName }).eq('id', data.user.id).eq('name', '');
  }

  return data.user;
};

// Registra que el usuario autenticado aceptó los términos vigentes (altas con Google/Apple,
// o cuentas existentes que aún no aceptan). RLS (profiles_update) limita la escritura a su perfil.
export const acceptTerms = async (userId: string): Promise<void> => {
  const { error } = await supabase
    .from('profiles')
    .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
    .eq('id', userId);
  if (error) throw toError(error as unknown as Error, 'No se pudo registrar la aceptación de los términos');
};

// Cerrar sesión
export const logout = async (): Promise<void> => {
  // Antes de cerrar sesión: RLS solo deja borrar el token al dueño autenticado.
  try {
    await unregisterPushToken();
  } catch (error) {
    logError('Error al desregistrar el push token', error);
  }
  passwordRecoveryPending = false;
  const { error } = await supabase.auth.signOut();
  if (!error) return;
  // Sin red, supabase-js devuelve error pero casi siempre ya borró la sesión del teléfono: eso es haber salido.
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (!data.session && !sessionError) {
    logWarning('Se cerró la sesión en el teléfono, pero no en el servidor');
    return;
  }
  // Con el token vencido y sin red no la borra: al volver la conexión seguiría dentro.
  logError('Error al cerrar sesión', error);
  throw new Error('No pudimos cerrar tu sesión. Revisa tu conexión e inténtalo de nuevo.');
};

// Usuario de la sesión guardada (sin ir a la red)
export const getCurrentUser = async (): Promise<AuthUser | null> => {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
};

// Escuchar cambios en el estado de autenticación
export const subscribeToAuthChanges = (
  callback: (user: AuthUser | null) => void
): (() => void) => {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    // El callback no debe esperar llamadas a Supabase dentro de onAuthStateChange
    // (bloquea el lock de auth); se difiere al siguiente tick.
    setTimeout(() => callback(session?.user ?? null), 0);
  });
  return () => data.subscription.unsubscribe();
};

// Restablecer contraseña: el correo trae un enlace que abre la app en reset-password.
export const resetPassword = async (email: string): Promise<void> => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: getResetPasswordRedirectUrl(),
  });
  if (error) throw toError(error, 'Error al restablecer contraseña');
};

const decodeParam = (value: string): string => {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
};

// Junta los parámetros del query y del fragmento (el flujo implícito usa #access_token=...).
const parseUrlParams = (url: string): Record<string, string> => {
  const params: Record<string, string> = {};
  const hashIndex = url.indexOf('#');
  const beforeHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const queryIndex = beforeHash.indexOf('?');
  const query = queryIndex >= 0 ? beforeHash.slice(queryIndex + 1) : '';
  [query, hash].forEach((part) => {
    part.split('&').forEach((pair) => {
      if (!pair) return;
      const eq = pair.indexOf('=');
      const key = decodeParam(eq >= 0 ? pair.slice(0, eq) : pair);
      params[key] = eq >= 0 ? decodeParam(pair.slice(eq + 1)) : '';
    });
  });
  return params;
};

export type SessionLinkType = 'recovery' | 'signup' | 'magiclink' | 'invite' | 'email_change' | string;

// Establece la sesión a partir de un enlace de correo (recuperación, confirmación...).
// Devuelve el tipo del enlace (p. ej. 'recovery', 'signup'); lanza si el enlace no es válido.
export const createSessionFromUrl = async (url: string): Promise<SessionLinkType> => {
  const params = parseUrlParams(url ?? '');

  if (params.error || params.error_code || params.error_description) {
    const code = params.error_code;
    throw new Error(
      (code && authErrorMessages[code]) ||
        params.error_description ||
        'El enlace no es válido o ya expiró.'
    );
  }

  const type = params.type || 'unknown';
  // Se activa antes de crear la sesión: setSession dispara SIGNED_IN y el listener
  // de useAuth no debe mandar al usuario al inicio antes de cambiar la contraseña.
  if (type === 'recovery') passwordRecoveryPending = true;

  try {
    if (params.access_token && params.refresh_token) {
      const { error } = await supabase.auth.setSession({
        access_token: params.access_token,
        refresh_token: params.refresh_token,
      });
      if (error) throw toError(error, 'No se pudo validar el enlace');
    } else if (params.code) {
      // Flujo PKCE (si se activa): el código se canjea por la sesión.
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) throw toError(error, 'No se pudo validar el enlace');
    } else {
      throw new Error('El enlace no es válido o ya expiró.');
    }
  } catch (error) {
    passwordRecoveryPending = false;
    throw error;
  }

  return type;
};

// Fija la contraseña nueva del usuario con sesión (tras abrir el enlace de recuperación).
export const updatePassword = async (newPassword: string): Promise<void> => {
  if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw toError(error, 'No se pudo actualizar la contraseña');
  passwordRecoveryPending = false;
};
