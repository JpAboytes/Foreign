import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { useUser } from '../../../context/UserContext';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import { ForumQuestion } from '../../../services/forumService';
import { useForumCategories } from '../../../hooks/useForumCategories';
import { useForumQuestions } from '../../../hooks/useForumQuestions';
import CategoryFilter from '../../../components/forum/CategoryFilter';
import QuestionCard from '../../../components/forum/QuestionCard';
import { categoryIcon } from '../../../components/forum/categoryIcon';
import ErrorState from '../../../components/common/ErrorState';
import EmptyState from '../../../components/common/EmptyState';
import AppText from '../../../components/ui/AppText';
import Button from '../../../components/ui/Button';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import SearchField from '../../../components/ui/SearchField';
import TextLink from '../../../components/ui/TextLink';
import { colors, shadows, spacing } from '../../../theme';

/** Falla que no impide usar lo que ya está en pantalla. */
function Retry({ message, onRetry, testID }: { message: string; onRetry: () => void; testID?: string }) {
  return (
    <View style={styles.retry} testID={testID}>
      <AppText variant="detail" color={colors.textMuted} style={styles.retryText}>
        {message}
      </AppText>
      <TextLink title="Reintentar" onPress={onRetry} />
    </View>
  );
}

export default function ForumScreen() {
  const router = useRouter();
  const { user } = useUser();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const list = useRef<FlatList<ForumQuestion>>(null);
  const { categories, find, error: categoriesError, reload: reloadCategories } = useForumCategories();
  const {
    questions, shown, stale, loading, refreshing, error, hasMore, loadingMore, moreError,
    loadMore, reload, refresh, addBlocked, syncAnswers, trackOpen,
  } = useForumQuestions(user?.id, category, search);

  // Al publicar, «Nueva pregunta» regresa aquí con su categoría; `published` cambia cada vez.
  const { published, category: publishedCategory } = useLocalSearchParams<{ published?: string; category?: string }>();
  const lastPublished = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!published || lastPublished.current === published) return;
    lastPublished.current = published;
    setSearch('');
    setCategory(publishedCategory ?? null);
    reload();
    void reloadCategories();
  }, [published, publishedCategory, reload, reloadCategories]);

  // Otra categoría o búsqueda empieza desde arriba.
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [shown]);

  // El botón atrás de Android limpia la búsqueda antes de salir.
  const searching = search.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!searching) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setSearch('');
        return true;
      });
      return () => subscription.remove();
    }, [searching])
  );

  const shownCategory = find(shown?.category)?.name;
  const emptyMessage = shown?.term
    ? `Nadie ha preguntado por “${shown.term}”${shownCategory ? ` en ${shownCategory}` : ''}.`
    : `Todavía no hay preguntas${shownCategory ? ` de ${shownCategory}` : ''}.`;

  // Se anuncia al llegar resultados, no al cargar otra página de los mismos.
  useEffect(() => {
    if (!shown) return;
    if (questions.length === 0) AccessibilityInfo.announceForAccessibility(emptyMessage);
    else if (shown.term) {
      const count = `${questions.length} ${questions.length === 1 ? 'resultado' : 'resultados'}`;
      AccessibilityInfo.announceForAccessibility(hasMore ? `Más de ${count}` : count);
    }
  }, [shown]);
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);
  useEffect(() => {
    if (moreError) AccessibilityInfo.announceForAccessibility('No pudimos cargar más.');
  }, [moreError]);

  // Al volver del detalle: pudo responder o llegar otra respuesta.
  const opened = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (opened.current) void syncAnswers(opened.current);
      opened.current = null;
    }, [syncAnswers])
  );

  const ask = () =>
    router.push({
      pathname: '/extra/newQuestion',
      params: { ...(category && { category }), ...(search.trim() && { text: search.trim() }) },
    });

  const openQuestion = (question: ForumQuestion, reply = false) => {
    trackOpen();
    opened.current = question.id;
    router.push({
      pathname: '/extra/questionDetail',
      params: { questionId: question.id, ...(reply && { reply: '1' }) },
    });
  };

  const retry = () => {
    reload();
    void reloadCategories();
  };

  const renderEmpty = () => {
    if (loading) return <CardListSkeleton testID="forum-loading" label="Cargando preguntas" height={152} />;
    if (!shown) {
      return (
        <View testID="forum-error">
          <ErrorState message={error ?? 'No pudimos cargar las preguntas.'} onRetry={retry} />
        </View>
      );
    }
    return (
      <EmptyState
        testID="forum-empty"
        icon={shown.term ? 'search' : categoryIcon(find(shown.category)?.icon) ?? 'chatbubbles-outline'}
        message={emptyMessage}
        action={{ label: shown.term ? 'Preguntar esto' : 'Hacer la primera', onPress: ask }}
        secondaryAction={
          shown.term && shown.category ? { label: 'Buscar en todas', onPress: () => setCategory(null) } : undefined
        }
      />
    );
  };

  const renderFooter = () => {
    if (moreError) {
      return (
        <Retry message="No pudimos cargar más." onRetry={loadMore} testID="forum-more-error" />
      );
    }
    return loadingMore ? (
      <ActivityIndicator color={colors.primary} accessibilityLabel="Cargando más preguntas" style={styles.footer} />
    ) : undefined;
  };

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        <View style={styles.filters}>
          <View style={styles.search}>
            <SearchField
              label="Buscar en el foro"
              placeholder="Busca si alguien ya preguntó"
              value={search}
              onChangeText={setSearch}
              testID="forum-search"
            />
          </View>
          <CategoryFilter categories={categories} selected={category} onSelect={setCategory} />
          {categoriesError && categories.length === 0 && !!shown && (
            <Retry message="No pudimos cargar las categorías." onRetry={reloadCategories} />
          )}
          {/* Falló al actualizar o al volver de publicar: la lista de abajo es la anterior. */}
          {!!error && !!shown && <Retry message={error} onRetry={retry} testID="forum-refresh-error" />}
        </View>
        <FlatList
          ref={list}
          data={questions}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          // Mientras llega lo nuevo se ve lo anterior, atenuado.
          style={stale && styles.stale}
          contentContainerStyle={questions.length > 0 && styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                refresh();
                void reloadCategories();
              }}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <QuestionCard
              question={item}
              categoryName={find(item.category)?.name}
              onPress={() => openQuestion(item)}
              onReply={() => openQuestion(item, true)}
              onUserPress={(userId) => router.push(`/extra/friendProfile?uid=${userId}`)}
              currentUserId={user?.id}
              onAuthorBlocked={addBlocked}
            />
          )}
          // Tras un error se reintenta con su botón, no al deslizar.
          onEndReached={() => !moreError && loadMore()}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={renderEmpty()}
          ListFooterComponent={renderFooter()}
        />
        {!searching && questions.length > 0 && (
          <Button
            title="Preguntar"
            icon="add"
            variant="light"
            onPress={ask}
            style={styles.ask}
            testID="forum-ask"
          />
        )}
      </MaxWidthContainer>
    </View>
  );
}

const ASK_HEIGHT = 52;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  filters: { gap: spacing.md, paddingBottom: spacing.md },
  search: { paddingHorizontal: spacing.lg },
  stale: { opacity: 0.5 },
  // El espacio de abajo deja ver completa la última tarjeta detrás de «Preguntar».
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: ASK_HEIGHT + spacing.xl },
  footer: { paddingVertical: spacing.md },
  retry: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  retryText: { flexShrink: 1 },
  ask: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.sm,
    minHeight: ASK_HEIGHT,
    boxShadow: shadows.floating,
  },
});
