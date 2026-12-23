import React, { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useUser } from '../../../context/UserContext';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import { ForumQuestion } from '../../../services/forumService';
import { useForumQuestions } from '../../../hooks/useForumQuestions';
import QuestionCard from '../../../components/forum/QuestionCard';
import ErrorState from '../../../components/common/ErrorState';
import EmptyState from '../../../components/common/EmptyState';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import MessageBar from '../../../components/ui/MessageBar';
import { colors, spacing } from '../../../theme';

export default function ForumScreen() {
  const router = useRouter();
  const [questionText, setQuestionText] = useState('');
  const { user } = useUser();
  
  const { 
    questions, 
    loading, 
    refreshing, 
    error,
    reload,
    addQuestion, 
    refreshQuestions 
  } = useForumQuestions(user?.id);

  const handleAddQuestion = async () => {
    if (!questionText.trim() || !user) return;

    const id = await addQuestion(questionText, user.id);
    // Si falla (p. ej. lenguaje ofensivo) se conserva el texto para editarlo.
    if (id) setQuestionText('');
  };

  const navigateToQuestionDetail = (question: ForumQuestion) => {
    router.push({
      pathname: '/extra/questionDetail',
      params: { questionId: question.id }
    });
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.container}>
        <CardListSkeleton testID="forum-loading" label="Cargando preguntas" height={152} />
      </View>
    );
  }

  if (error && questions.length === 0) {
    return (
      <View style={styles.container} testID="forum-error">
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MaxWidthContainer>
        {/* Arriba de la lista para que el teclado no lo tape. */}
        <MessageBar
          label="Tu pregunta"
          placeholder="Pregunta lo que sea"
          value={questionText}
          onChangeText={setQuestionText}
          onSend={handleAddQuestion}
          sendLabel="Enviar pregunta"
          inputTestID="forum-question-input"
          sendTestID="forum-question-send"
          style={styles.ask}
        />
        <FlatList
          data={questions}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refreshQuestions} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <QuestionCard
              question={item}
              onPress={() => navigateToQuestionDetail(item)}
              onUserPress={(userId) => router.push(`/extra/friendProfile?uid=${userId}`)}
              currentUserId={user?.id}
              onAuthorBlocked={refreshQuestions}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              testID="forum-empty"
              icon="chatbubbles-outline"
              message="Aún no hay preguntas. ¡Haz la primera!"
            />
          }
        />
      </MaxWidthContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  ask: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
});
