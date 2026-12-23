import { supabase } from './supabase/client';

// Declaración de 18+. Es una por persona y la comparten roomies, raites y eventos.

export const hasConfirmedAdult = async (userId: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('adult_confirmations')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
};

// user_id y la fecha los pone la base a partir de la sesión.
export const confirmAdult = async (): Promise<void> => {
  const { error } = await supabase.from('adult_confirmations').insert({});
  // 23505: ya lo había confirmado
  if (error && error.code !== '23505') throw error;
};
