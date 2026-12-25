import React, { createContext, useState, useEffect, useContext, useCallback, useRef } from 'react';
import { AuthUser, subscribeToAuthChanges } from '../services/auth';
import { getUserProfile, UserProfile } from '../services/userService';
import { uploadPendingProfilePhoto } from '../services/pendingPhotoService';

import { logError } from '../services/monitoring';
type UserContextType = {
  user: AuthUser | null;
  userProfile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
};

const UserContext = createContext<UserContextType>({
  user: null,
  userProfile: null,
  loading: true,
  refreshProfile: async () => {},
});

export const UserProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Cuenta del último evento de sesión: el perfil que llega después de salir o cambiar de cuenta se descarta.
  const sessionUserId = useRef<string | null>(null);

  // Función para recuperar datos del perfil
  const fetchUserProfile = useCallback(async (authUser: AuthUser): Promise<UserProfile | null> => {
    try {
      const profile = await getUserProfile(authUser.id);
      if (sessionUserId.current !== authUser.id) return null;
      setUserProfile(profile ? { ...profile, email: authUser.email ?? null } : null);
      return profile;
    } catch (error) {
      logError('Error fetching user profile', error);
      return null;
    }
  }, []);

  // Función para refrescar el perfil (útil después de actualizaciones)
  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchUserProfile(user);
    }
  }, [user, fetchUserProfile]);

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(async (authUser) => {
      const userId = authUser?.id ?? null;
      // Si cambia la cuenta, el perfil anterior no se queda mientras carga (o si falla) el nuevo.
      if (userId !== sessionUserId.current) setUserProfile(null);
      sessionUserId.current = userId;
      setLoading(true);
      setUser(authUser);

      const profile = authUser ? await fetchUserProfile(authUser) : null;
      if (sessionUserId.current !== userId) return;

      setLoading(false);

      // Foto elegida en el registro, antes de confirmar el correo. Sin bloquear la entrada a la app.
      if (authUser && profile) {
        const photo = await uploadPendingProfilePhoto(authUser.id, !!profile.photo);
        if (photo) {
          setUserProfile(prev => (prev?.uid === authUser.id ? { ...prev, photo } : prev));
        }
      }
    });

    return () => unsubscribe();
  }, [fetchUserProfile]);

  return (
    <UserContext.Provider value={{ user, userProfile, loading, refreshProfile }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);
