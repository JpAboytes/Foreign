import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { usePreventRemove, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ErrorState from '../../components/common/ErrorState';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import { useUser } from '../../context/UserContext';
import { logError } from '../../services/monitoring';
import { deleteMyHabits, getMyHabits, saveMyHabits } from '../../services/roomieProfileService';
import { colors, spacing } from '../../theme';
import { HABIT_QUESTIONS, HABITS, type HabitAnswer, type HabitAnswers } from '../../utils/housing';

export default function RoomieHabitsScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user } = useUser();
  const [answers, setAnswers] = useState<Partial<HabitAnswers>>({});
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  // Mientras se guarda no se sale: si falla, la persona no se enteraría.
  usePreventRemove(saving && !done, () => {});

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(false);
    try {
      const current = await getMyHabits(user.id);
      setAnswers(current ?? {});
      setSaved(current !== null);
    } catch (e) {
      logError('Error cargando mis hábitos', e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/extra/roomies'));

  // Se sale después del render en el que ya se permite.
  useEffect(() => {
    if (done) leave();
    // Solo al terminar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const run = async (action: () => Promise<void>, failure: string) => {
    setSaving(true);
    setError('');
    try {
      await action();
      setDone(true);
    } catch (e) {
      logError('Error guardando mis hábitos', e);
      setError(failure);
      setSaving(false);
    }
  };

  const save = () => {
    if (!user) return;
    const missing = HABITS.filter((habit) => answers[habit] === undefined);
    if (missing.length > 0) {
      setError(`Te falta contestar: ${missing.map((habit) => HABIT_QUESTIONS[habit].label.toLowerCase()).join(', ')}.`);
      return;
    }
    void run(() => saveMyHabits(user.id, answers as HabitAnswers), 'No pudimos guardar tus respuestas. Inténtalo de nuevo.');
  };

  const confirmDelete = () => {
    if (!user) return;
    Alert.alert('¿Borrar tus respuestas?', 'Dejarás de ver qué tan compatible eres con otras personas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => run(() => deleteMyHabits(user.id), 'No pudimos borrar tus respuestas. Inténtalo de nuevo.'),
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>
        {loading ? (
          <CardListSkeleton label="Cargando tus hábitos" height={96} rounded="photo" testID="habits-loading" />
        ) : loadError ? (
          <ErrorState message="No pudimos cargar tus hábitos. Revisa tu internet." onRetry={load} />
        ) : (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}>
            <AppText variant="title" accessibilityRole="header">
              ¿Cómo eres para compartir casa?
            </AppText>
            <AppText color={colors.textMuted} testID="habits-privacy">
              No mostramos tus respuestas, solo en qué coinciden o chocan con quien también contestó. Comparando,
              alguien podría deducirlas.
            </AppText>
            {HABITS.map((habit) => (
              <ChoiceGroup
                key={habit}
                label={HABIT_QUESTIONS[habit].label}
                options={HABIT_QUESTIONS[habit].options.map((label, value) => ({ value, label }))}
                isSelected={(value) => answers[habit] === value}
                onPress={(value) => {
                  setError('');
                  setAnswers((current) => ({ ...current, [habit]: value as HabitAnswer }));
                }}
                testID={`habit-${habit}`}
              />
            ))}
            {!!error && (
              <AppText color={colors.pink} accessibilityRole="alert" testID="habits-error">
                {error}
              </AppText>
            )}
            <Button title="Guardar" size="large" loading={saving} onPress={save} testID="habits-save" />
            <Button title="Ahora no" size="large" variant="secondary" disabled={saving} onPress={leave} />
            {saved && (
              <Button
                title="Borrar mis respuestas"
                size="large"
                variant="secondary"
                icon="trash-outline"
                disabled={saving}
                onPress={confirmDelete}
                testID="habits-delete"
              />
            )}
          </ScrollView>
        )}
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
});
