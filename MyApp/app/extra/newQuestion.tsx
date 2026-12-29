import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '../../context/UserContext';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import { categoryIcon } from '../../components/forum/categoryIcon';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import FilterPill from '../../components/ui/FilterPill';
import TextLink from '../../components/ui/TextLink';
import { useForumCategories } from '../../hooks/useForumCategories';
import { useRetryId } from '../../hooks/useRetryId';
import { createQuestion, QUESTION_MAX_LENGTH } from '../../services/forumService';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import { ObjectionableContentError } from '../../utils/contentFilter';

type Errors = { text?: string; category?: string; form?: string };

export default function NewQuestionScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user } = useUser();
  const params = useLocalSearchParams<{ text?: string; category?: string }>();
  const [text, setText] = useState((params.text ?? '').slice(0, QUESTION_MAX_LENGTH));
  const [category, setCategory] = useState<string | null>(params.category ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const retry = useRetryId();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { categories, loading, error: categoriesError, reload } = useForumCategories();

  const fail = (found: Errors) => {
    setErrors(found);
    // En Android ya lo dicen las regiones vivas de los mensajes.
    const message = found.text ?? found.category ?? found.form;
    if (Platform.OS === 'ios' && message) AccessibilityInfo.announceForAccessibility(message);
  };

  const publish = async () => {
    if (submitting.current) return;
    // La que llegó del foro pudo desactivarse: tiene que ser una de las que se ven.
    const chosen = categories.find(({ slug }) => slug === category);
    const found: Errors = {
      text: text.trim() ? undefined : 'Escribe tu pregunta.',
      category: chosen ? undefined : 'Elige una categoría para publicar.',
    };
    if (found.text || !chosen || !user) return fail(found);
    setErrors({});

    submitting.current = true;
    setSaving(true);
    try {
      await createQuestion(text, chosen.slug, user.id, retry.idFor(user.id, chosen.slug, text.trim()));
      retry.clear();
      // Si la persona salió mientras se enviaba, no se le mueve de donde esté.
      if (!mounted.current) return;
      // `dismissTo` regresa al foro que ya está abierto; `published` cambia para que recargue cada vez.
      router.dismissTo({
        pathname: '/(drawer)/(tabs)/forum',
        params: { category: chosen.slug, published: String(Date.now()) },
      });
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        fail({ text: error.message });
      } else {
        logError('Error al crear pregunta', error);
        fail({ form: 'No se pudo publicar. Tu pregunta sigue aquí; inténtalo otra vez.' });
      }
      // Al publicar se queda ocupado hasta que la pantalla se cierra, para no enviar dos veces.
      submitting.current = false;
      setSaving(false);
    }
  };

  const renderCategories = () => {
    if (categories.length > 0) {
      return (
        <View style={styles.pills}>
          {categories.map(({ slug, name, icon }) => (
            <FilterPill
              key={slug}
              label={name}
              icon={categoryIcon(icon)}
              selected={slug === category}
              onPress={() => {
                setCategory(slug);
                setErrors((current) => ({ ...current, category: undefined }));
              }}
              testID={`new-question-category-${slug}`}
            />
          ))}
        </View>
      );
    }
    if (loading) return <ActivityIndicator color={colors.primary} accessibilityLabel="Cargando categorías" />;
    return (
      <View style={styles.categoriesError} accessibilityLiveRegion="polite">
        <AppText color={colors.textMuted}>
          {categoriesError ? 'No pudimos cargar las categorías.' : 'No hay categorías disponibles.'}
        </AppText>
        <TextLink title="Reintentar" onPress={reload} />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // Con el teclado abierto no hace falta el margen de la barra de gestos.
      keyboardVerticalOffset={-bottom}
    >
      <ScreenHeader title="Nueva pregunta" onBack={router.back} />
      <MaxWidthContainer>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Field
            label="Tu pregunta"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setErrors((current) => ({ ...current, text: undefined }));
            }}
            error={errors.text}
            hint={`${text.length} de ${QUESTION_MAX_LENGTH}`}
            maxLength={QUESTION_MAX_LENGTH}
            multiline
            editable={!saving}
            testID="new-question-text"
          />
          <View style={styles.group}>
            <AppText variant="label" accessibilityRole="header">
              ¿De qué se trata?
            </AppText>
            {renderCategories()}
            {!!errors.category && (
              <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
                {errors.category}
              </AppText>
            )}
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: bottom + spacing.md }]}>
          <AppText
            variant="caption"
            color={errors.form ? colors.pink : colors.textMuted}
            accessibilityLiveRegion={errors.form ? 'polite' : 'none'}
            style={styles.note}
          >
            {errors.form ?? 'La verán quienes tengan cuenta en Foreign.'}
          </AppText>
          <Button title="Publicar pregunta" size="large" loading={saving} onPress={publish} testID="new-question-submit" />
        </View>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.xl, padding: spacing.lg },
  group: { gap: spacing.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  categoriesError: { alignItems: 'flex-start' },
  footer: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  note: { textAlign: 'center' },
});
