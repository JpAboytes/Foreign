import React, { useCallback, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useUser } from '../../context/UserContext';
import ModerationActions from '../../components/moderation/ModerationActions';
import { ForumAnswer, createAnswer } from '../../services/forumService';
import { useQuestionDetail } from '../../hooks/useQuestionDetail';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import AuthorRow from '../../components/forum/AuthorRow';
import Stat from '../../components/forum/Stat';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import AppText from '../../components/ui/AppText';
import Card from '../../components/ui/Card';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import MessageBar from '../../components/ui/MessageBar';
import Tag from '../../components/ui/Tag';
import { formatTimeAgo } from '../../utils/formatters';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';

export default function QuestionDetailScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  // `reply` llega al tocar «Responder»: abre con el teclado listo.
  const { questionId, reply } = useLocalSearchParams();
  const [newAnswer, setNewAnswer] = useState('');
  const { user } = useUser();
  const {
    question,
    answers,
    loading: questionLoading,
    error,
    answersLoading: loading,
    answersError,
    refreshing,
    reload,
    reloadAnswers,
    refresh: onRefresh,
    loadAnswers,
  } = useQuestionDetail(questionId as string | undefined, user?.id);

  // Obtener las respuestas (también al volver del detalle de una respuesta)
  useFocusEffect(
    useCallback(() => {
      loadAnswers();
    }, [loadAnswers])
  );

  // La notificación al autor de la pregunta la crea un trigger en la base de datos.
  const sendAnswer = async () => {
    if (!newAnswer.trim() || !user || !questionId) return;

    try {
      await createAnswer(questionId as string, newAnswer, user.id);
      setNewAnswer('');
      await loadAnswers();
    } catch (error) {
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      logError('Error al enviar respuesta', error);
    }
  };

  const goToAnswerDetail = (answer: ForumAnswer) => {
    router.push({
      pathname: '/extra/answerDetail',
      params: { 
        questionId: questionId as string,
        answerId: answer.id
      }
    });
  };

  const goToUserProfile = (userId?: string) => {
    if (userId) router.push(`/extra/friendProfile?uid=${userId}`);
  };

  const renderAnswers = () => {
    if (loading) return <CardListSkeleton label="Cargando respuestas" height={140} count={2} />;
    if (answersError) {
      return (
        <View style={styles.answersError} testID="questionDetail-error">
          <ErrorState message={answersError} onRetry={reloadAnswers} />
        </View>
      );
    }
    return (
      <EmptyState
        testID="questionDetail-empty"
        icon="chatbubble-outline"
        message="Aún no hay respuestas. ¡Sé la primera persona en responder!"
      />
    );
  };

  const renderAnswer = ({ item }: { item: ForumAnswer }) => (
    <Pressable accessibilityRole="button" onPress={() => goToAnswerDetail(item)}>
      {({ pressed }) => (
        <Card style={[styles.card, pressed && styles.pressed]}>
          <AuthorRow
            author={item.user}
            time={formatTimeAgo(item.timestamp)}
            onPress={() => goToUserProfile(item.user?.id)}
          >
            <ModerationActions
              currentUserId={user?.id}
              authorId={item.userId}
              authorName={item.user?.name}
              targetType="forum_answer"
              targetId={item.id}
              reportTitle="Reportar respuesta"
              onBlocked={loadAnswers}
            />
          </AuthorRow>
          <AppText>{item.content}</AppText>
          <View style={styles.stats}>
            <Stat icon="heart-outline" text={String(item.likes || 0)} accessibilityLabel={`${item.likes || 0} me gusta`} />
            <Stat
              icon="chatbubble-outline"
              text={String(item.commentCount || 0)}
              accessibilityLabel={`${item.commentCount || 0} comentarios`}
            />
            <AppText variant="label" color={colors.primary} style={styles.more}>
              Ver comentarios
            </AppText>
          </View>
        </Card>
      )}
    </Pressable>
  );

  const renderContent = () => {
    if (questionLoading) {
      return <CardListSkeleton testID="questionDetail-loading" label="Cargando pregunta" height={140} />;
    }
    if (error) {
      return (
        <View style={styles.container} testID="questionDetail-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    if (!question) {
      return (
        <View style={styles.centered}>
          <EmptyState
            testID="questionDetail-empty"
            icon="alert-circle-outline"
            message="No se encontró la pregunta"
            action={{ label: 'Volver al foro', onPress: router.back }}
          />
        </View>
      );
    }
    return (
      <>
        <FlatList
          data={answers}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <AuthorRow
                author={question.user}
                time={formatTimeAgo(question.timestamp)}
                onPress={() => goToUserProfile(question.user?.id)}
              >
                <ModerationActions
                  currentUserId={user?.id}
                  authorId={question.user?.id}
                  authorName={question.user?.name}
                  targetType="forum_question"
                  targetId={question.id}
                  reportTitle="Reportar pregunta"
                  onBlocked={() => router.back()}
                />
              </AuthorRow>
              <AppText variant="title">{question.title}</AppText>
              {!!question.categoryName && (
                <View style={styles.category}>
                  <Tag label={question.categoryName} />
                </View>
              )}
              <AppText variant="headline" accessibilityRole="header">
                Respuestas ({answers.length})
              </AppText>
            </View>
          }
          ListEmptyComponent={renderAnswers()}
          renderItem={renderAnswer}
        />
        <MessageBar
          label="Tu respuesta"
          placeholder="Escribe una respuesta"
          autoFocus={reply === '1'}
          inputTestID="question-answer-input"
          value={newAnswer}
          onChangeText={setNewAnswer}
          onSend={sendAnswer}
          sendLabel="Enviar respuesta"
          style={{ paddingBottom: bottom + spacing.sm }}
        />
      </>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // Con el teclado abierto no hace falta el margen de la barra de gestos.
      keyboardVerticalOffset={-bottom}
    >
      <ScreenHeader title="Pregunta" onBack={router.back} />
      <MaxWidthContainer>{renderContent()}</MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center' },
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.lg, paddingTop: spacing.sm },
  category: { flexDirection: 'row' },
  card: { gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.75 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  more: { flex: 1, textAlign: 'right' },
  answersError: { minHeight: 260 },
});
