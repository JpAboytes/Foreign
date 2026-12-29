import { useState, useEffect, useCallback, useRef } from 'react';
import * as AuthService from '../services/auth';
import * as UserService from '../services/userService';
import { uploadProfileImage } from '../services/imageService';
import { savePendingProfilePhoto } from '../services/pendingPhotoService';
import { usePathname, useRouter } from 'expo-router';
import { Alert } from '../utils/alerts';

import { logError } from '../services/monitoring';
export interface AuthState {
  user: AuthService.AuthUser | null;
  userProfile: UserService.UserProfile | null;
  isLoading: boolean;
  isAdmin: boolean;
}

export interface AuthActions {
  login: (email: string, password: string) => Promise<void>;
  /** true si la cuenta quedó creada; si no, ya avisó del error. */
  signup: (
    email: string,
    password: string,
    profileData: Partial<UserService.UserProfile>,
    acceptedTerms: boolean
  ) => Promise<boolean>;
  loginWithGoogle: (idToken: string, nonce?: string) => Promise<void>;
  loginWithGoogleNative: () => Promise<void>;
  loginWithApple: () => Promise<void>;
  acceptTerms: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<UserService.UserProfile>) => Promise<void>;
}

const LOGIN_PATHS = ['/', '/login'];
// En Android el regreso de Google (mx.foreign.app:/oauthredirect) también le llega al router.
const ENTRY_PATHS = [...LOGIN_PATHS, '/oauthredirect'];

export function useAuth(): [AuthState, AuthActions] {
  const [state, setState] = useState<AuthState>({
    user: null,
    userProfile: null,
    isLoading: true,
    isAdmin: false,
  });

  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Cuenta del último evento de sesión. Un perfil que llega cuando ya se cerró sesión (o entró otra
  // cuenta) se descarta: si no, regresaba a la app a quien acababa de salir.
  const sessionUserId = useRef<string | null>(null);

  // La persona acaba de pedir entrar con su correo, Google o Apple desde esta pantalla.
  const enteringRef = useRef(false);

  // Función para actualizar el estado con datos del usuario
  const refreshUserState = useCallback(async (user: AuthService.AuthUser | null) => {
    sessionUserId.current = user?.id ?? null;
    if (!user) {
      setState({
        user: null,
        userProfile: null,
        isLoading: false,
        isAdmin: false,
      });
      return null;
    }

    try {
      const userProfile = await UserService.getUserProfile(user.id);
      if (sessionUserId.current !== user.id) return null;
      const profile = userProfile ? { ...userProfile, email: user.email ?? null } : null;

      setState({
        user,
        userProfile: profile,
        isLoading: false,
        isAdmin: !!profile?.isAdmin,
      });
      return profile;
    } catch (error) {
      logError('Error refreshing user state', error);
      if (sessionUserId.current !== user.id) return null;
      // Se conserva el perfil ya cargado solo si es de la misma cuenta.
      setState(prev =>
        prev.user?.id === user.id
          ? { ...prev, user, isLoading: false }
          : { user, userProfile: null, isLoading: false, isAdmin: false }
      );
      return null;
    }
  }, []);

  // Suscribirse a cambios de autenticación
  useEffect(() => {
    let active = true;
    const unsubscribe = AuthService.subscribeToAuthChanges(async (user) => {
      const profile = await refreshUserState(user);
      if (!user || !active || sessionUserId.current !== user.id) return;

      // Solo la entrada redirige. Un arranque emite más de un evento de sesión, y el chat y los mensajes
      // también usan este hook: sin esto, un evento tardío saca al usuario de la pantalla que ya abrió.
      if (!ENTRY_PATHS.includes(pathnameRef.current)) return;

      // Enlace de recuperación abierto: la pantalla reset-password decide a dónde ir. Si se salió de ella
      // sin cambiar la contraseña y entró por su cuenta, sí se redirige; si no, se quedaba en el login.
      const entering = enteringRef.current;
      enteringRef.current = false;
      if (AuthService.isPasswordRecoveryPending() && !entering) return;

      // Sin términos aceptados (alta con Google/Apple o cuenta previa) se queda en login,
      // que muestra la pantalla de aceptación.
      if (profile && (!profile.termsAcceptedAt || profile.termsVersion !== AuthService.TERMS_VERSION)) {
        // Ya en el login, volver a abrirlo lo reinicia sin parar y no deja aceptar.
        if (!LOGIN_PATHS.includes(pathnameRef.current)) router.replace('/login');
        return;
      }

      // Redirigir basado en el tipo de usuario
      if (profile?.isAdmin) {
        router.replace('/(drawer)/(adminTabs)');
      } else {
        router.replace('/(drawer)/(tabs)/feed');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshUserState, router]);

  // Acciones de autenticación
  const actions: AuthActions = {
    login: async (email: string, password: string) => {
      try {
        enteringRef.current = true;
        setState(prev => ({ ...prev, isLoading: true }));
        await AuthService.loginWithEmail(email, password);
        // El listener de auth carga el perfil y redirige.
      } catch (error: any) {
        enteringRef.current = false;
        Alert.alert('Error en Login', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    signup: async (
      email: string,
      password: string,
      profileData: Partial<UserService.UserProfile>,
      acceptedTerms: boolean = false
    ) => {
      try {
        setState(prev => ({ ...prev, isLoading: true }));
        const { user, needsEmailConfirmation } = await AuthService.registerWithEmail(email, password, {
          name: profileData.name,
          university: profileData.university,
          campus_id: profileData.campusId ?? undefined,
          origin_state: profileData.originState,
          interests: profileData.interests,
        }, acceptedTerms);

        if (needsEmailConfirmation) {
          const photoSaved =
            !!user && !!profileData.photo && (await savePendingProfilePhoto(user.id, profileData.photo));
          setState(prev => ({ ...prev, isLoading: false }));
          Alert.alert(
            'Confirma tu correo',
            `Te enviamos un enlace de confirmación. Ábrelo y después inicia sesión. ${
              photoSaved
                ? 'Tu foto se agregará al entrar desde este teléfono.'
                : 'Podrás agregar tu foto desde tu perfil.'
            }`
          );
          return true;
        }

        // Con sesión activa ya se puede subir la foto a la carpeta del usuario.
        if (user && profileData.photo) {
          try {
            const photoURL = await uploadProfileImage(profileData.photo, user.id);
            await UserService.createOrUpdateUserProfile(user.id, { photo: photoURL });
            await refreshUserState(user);
          } catch (error) {
            // La cuenta ya existe: un «Error en Registro» haría que intentara crearla otra vez.
            logError('Error subiendo la foto del registro', error);
            const photoSaved = await savePendingProfilePhoto(user.id, profileData.photo);
            setState(prev => ({ ...prev, isLoading: false }));
            Alert.alert(
              'Tu cuenta está lista',
              photoSaved
                ? 'No pudimos subir tu foto. Lo intentaremos otra vez cuando vuelvas a abrir la app.'
                : 'No pudimos subir tu foto. Puedes agregarla desde tu perfil.'
            );
          }
        }
        return true;
      } catch (error: any) {
        Alert.alert('Error en Registro', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
        return false;
      }
    },

    loginWithGoogle: async (idToken: string, nonce?: string) => {
      try {
        enteringRef.current = true;
        setState(prev => ({ ...prev, isLoading: true }));
        await AuthService.signInWithGoogle(idToken, nonce);
      } catch (error: any) {
        enteringRef.current = false;
        Alert.alert('Error en Login con Google', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    loginWithGoogleNative: async () => {
      try {
        enteringRef.current = true;
        setState(prev => ({ ...prev, isLoading: true }));
        const user = await AuthService.signInWithGoogleNative();
        if (!user) {
          enteringRef.current = false;
          setState(prev => ({ ...prev, isLoading: false }));
        }
      } catch (error: any) {
        enteringRef.current = false;
        Alert.alert('Error en Login con Google', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    loginWithApple: async () => {
      try {
        enteringRef.current = true;
        setState(prev => ({ ...prev, isLoading: true }));
        const user = await AuthService.signInWithApple();
        if (!user) {
          enteringRef.current = false;
          setState(prev => ({ ...prev, isLoading: false }));
        }
      } catch (error: any) {
        enteringRef.current = false;
        Alert.alert('Error en Login con Apple', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    acceptTerms: async () => {
      try {
        if (!state.user) throw new Error('No hay usuario autenticado');
        setState(prev => ({ ...prev, isLoading: true }));
        await AuthService.acceptTerms(state.user.id);
        if (sessionUserId.current !== state.user.id) return; // la sesión terminó mientras se guardaba
        const profile = await refreshUserState(state.user);
        router.replace(profile?.isAdmin ? '/(drawer)/(adminTabs)' : '/(drawer)/(tabs)/feed');
      } catch (error: any) {
        Alert.alert('Error', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    logout: async () => {
      try {
        setState(prev => ({ ...prev, isLoading: true }));
        await AuthService.logout();
        router.replace('/login');
      } catch (error: any) {
        Alert.alert('Error al cerrar sesión', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },

    updateProfile: async (data: Partial<UserService.UserProfile>) => {
      try {
        if (!state.user) throw new Error('No hay usuario autenticado');

        setState(prev => ({ ...prev, isLoading: true }));
        await UserService.createOrUpdateUserProfile(state.user.id, data);
        await refreshUserState(state.user);
      } catch (error: any) {
        Alert.alert('Error al actualizar perfil', error.message);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    },
  };

  return [state, actions];
}
