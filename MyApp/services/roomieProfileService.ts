import { supabase } from './supabase/client';
import { HABITS, type HabitAnswers } from '../utils/housing';

// Respuestas de hábitos. Son privadas: la base solo deja leer las propias.

export const getMyHabits = async (userId: string): Promise<HabitAnswers | null> => {
  const { data, error } = await supabase
    .from('roomie_profiles')
    .select('schedule, cleanliness, guests, noise, smoking, pets')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  // El check de la tabla garantiza 0, 1 o 2.
  return data as HabitAnswers | null;
};

export const saveMyHabits = async (userId: string, answers: HabitAnswers): Promise<void> => {
  const row = Object.fromEntries(HABITS.map((habit) => [habit, answers[habit]])) as HabitAnswers;
  const { error } = await supabase.from('roomie_profiles').upsert({ user_id: userId, ...row });
  if (error) throw error;
};

export const deleteMyHabits = async (userId: string): Promise<void> => {
  const { error } = await supabase.from('roomie_profiles').delete().eq('user_id', userId);
  if (error) throw error;
};
