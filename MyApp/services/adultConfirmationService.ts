import { supabase } from './supabase/client';

// Declaración de 18 años o más: una por cuenta, compartida entre raites y roomies.
export const hasConfirmedAdult = async (userId: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('adult_confirmations')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
};

// La base pone a quién y cuándo.
export const confirmAdult = async (): Promise<void> => {
  const { error } = await supabase.from('adult_confirmations').insert({});
  // 23505: ya lo había declarado
  if (error && error.code !== '23505') throw error;
};
