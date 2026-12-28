import { supabase } from './supabase/client';
import { getAppleRevocationCode } from './auth';

// Preferencia de notificaciones del usuario autenticado (profiles.notifications_enabled).
export const getNotificationsEnabled = async (userId: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('profiles')
    .select('notifications_enabled')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.notifications_enabled ?? true;
};

export const setNotificationsEnabled = async (userId: string, value: boolean): Promise<void> => {
  const { error } = await supabase.from('profiles').update({ notifications_enabled: value }).eq('id', userId);
  if (error) throw error;
};

// «Aparecer en sugerencias» (profiles.discoverable): también controla la lista para agregar amigos.
export const getDiscoverable = async (userId: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('profiles')
    .select('discoverable')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.discoverable ?? true;
};

export const setDiscoverable = async (userId: string, value: boolean): Promise<void> => {
  const { error } = await supabase.from('profiles').update({ discoverable: value }).eq('id', userId);
  if (error) throw error;
};

// Correo y método de acceso de la sesión actual. Solo quien entró con correo y contraseña
// puede reconfirmar con contraseña; con Google o Apple no hay contraseña que pedir.
export const getAccountAccessInfo = async (): Promise<{ email: string | null; hasPassword: boolean; hasApple: boolean }> => {
  const { data } = await supabase.auth.getUser();
  // Sin respuesta del servidor se usa la sesión guardada: si no, parecería una cuenta sin contraseña
  // y se podría borrar sin confirmarla.
  const user = data.user ?? (await supabase.auth.getSession()).data.session?.user;
  if (!user) throw new Error('No pudimos verificar tu cuenta. Intenta de nuevo.');
  return {
    email: user.email ?? null,
    hasPassword: !!user.identities?.some((i) => i.provider === 'email'),
    hasApple: !!user.identities?.some((i) => i.provider === 'apple'),
  };
};

// Elimina la cuenta del usuario autenticado. Si entra con contraseña se reconfirma antes.
// La Edge Function delete-account (JWT del usuario, sin user_id en el cuerpo) borra sus archivos
// de Storage (avatars y post-images) y después auth.users, que en cascada borra perfil y contenido.
// Si la cuenta usa Apple, se confirma con Apple para que el servidor revoque ese acceso; si la persona cancela,
// lanza AppleConfirmationCanceledError y no borra nada (con skipApple se borra sin confirmarlo).
// appleAccessRemains: la cuenta se borró, pero el acceso de Apple se tiene que quitar a mano.
export const deleteMyAccount = async (
  password?: string,
  { skipApple = false }: { skipApple?: boolean } = {}
): Promise<{ appleAccessRemains: boolean }> => {
  const { email, hasPassword, hasApple } = await getAccountAccessInfo();
  if (hasPassword) {
    if (!email || !password) throw new Error('Ingresa tu contraseña para confirmar.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      // Sin red o con demasiados intentos la contraseña puede estar bien: no decir que es incorrecta.
      throw new Error(
        error.code === 'invalid_credentials'
          ? 'Contraseña incorrecta.'
          : 'No pudimos verificar tu contraseña. Intenta de nuevo.'
      );
    }
  }

  const appleCode = hasApple && !skipApple ? await getAppleRevocationCode() : null;
  const { data, error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
    ...(appleCode ? { body: { apple_authorization_code: appleCode } } : {}),
  });
  if (error) throw new Error('No se pudo eliminar la cuenta. Intenta de nuevo.');

  // La sesión local ya no es válida; se limpia sin llamar al servidor.
  await supabase.auth.signOut({ scope: 'local' });
  return { appleAccessRemains: hasApple && data?.apple !== 'revoked' };
};
