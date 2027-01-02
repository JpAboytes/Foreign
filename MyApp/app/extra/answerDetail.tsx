import React from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useUser } from '../../context/UserContext';
import ModerationActions from '../../components/moderation/ModerationActions';
import { ForumComment, addAnswerComment, toggleAnswerLike } from '../../services/forumService';
import { useAnswerDetail } from '../../hooks/useAnswerDetail';
import { useForumReply } from '../../hooks/useForumReply';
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
import { Alert } from '../../utils/alerts';
import { formatTimeAgo } from '../../utils/formatters';
import { logError } from '../../services/monitoring';
import { colors, radius, spacing, touchTarget } from '../../theme';

export default function AnswerDetailScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { answerId } = useLocalSearchParams();
  const { user } = useUser();
  const {
    answer,
    setAnswer,
    isLiked,
    setIsLiked,
    comments,
    loading: answerLoading,
    error,
    commentsLoading: loading,
    commentsError,
    refreshing,
    reload,
    reloadComments,
    refresh: onRefresh,
    loadComments,
    hideAuthor,
  } = useAnswerDetail(answerId as string | undefined, user?.id);

  // La notificación al autor de la respuesta la crea un trigger en la base de datos.
  const reply = useForumReply([String(user?.id), String(answerId)], async (text, id) => {
    // Sin sesión también se avisa y se conserva el texto.
    if (!user || !answer) throw new Error('Falta la sesión para contestar');
    await addAnswerComment(answer.id, text, user.id, id);
  }, loadComments);

  const toggleLike = async () => {
    if (!user || !answer) return;

    try {
      await toggleAnswerLike(answer.id, user.id, isLiked);
      setAnswer({ ...answer, likes: answer.likes + (isLiked ? -1 : 1) });
      setIsLiked(!isLiked);
    } catch (error) {
      logError('Error al dar like a la respuesta', error);
      Alert.alert('No se guardó tu «me gusta»', 'Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  const renderComment = ({ item }: { item: ForumComment }) => (
    <Card style={styles.card}>
      <AuthorRow author={item.user} time={formatTimeAgo(item.timestamp)}>
        <ModerationActions
          currentUserId={user?.id}
          authorId={item.user.id}
          authorName={item.user.name}
          // Los comentarios de respuestas del foro no tienen tipo propio en reports: se reporta al autor.
          targetType="user"
          targetId={item.user.id}
          reportTitle="Reportar al autor del comentario"
          // Si también escribió la respuesta, se regresa: tampoco se quiere ver.
          onBlocked={(id) => (id === answer?.userId ? router.back() : hideAuthor(id))}
          size={20}
        />
      </AuthorRow>
      <AppText>{item.content}</AppText>
      <Stat icon="heart-outline" text={String(item.likes || 0)} accessibilityLabel={`${item.likes || 0} me gusta`} />
    </Card>
  );

  const renderNoComments = () => {
    if (loading) return <CardListSkeleton label="Cargando comentarios" height={120} count={2} />;
    if (commentsError) {
      return (
        <View style={styles.commentsError} testID="answerDetail-error">
          <ErrorState message={commentsError} onRetry={reloadComments} />
        </View>
      );
    }
    return (
      <EmptyState
        testID="answerDetail-empty"
        icon="chatbubble-outline"
        message="Aún no hay comentarios. ¡Escribe el primero!"
      />
    );
  };

  const renderContent = () => {
    if (answerLoading) {
      return <CardListSkeleton testID="answerDetail-loading" label="Cargando respuesta" height={140} />;
    }
    if (error) {
      return (
        <View style={styles.container} testID="answerDetail-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    if (!answer) {
      return (
        <View style={styles.centered}>
          <EmptyState
            testID="answerDetail-empty"
            icon="alert-circle-outline"
            message="No se encontró la respuesta"
            action={{ label: 'Volver a la pregunta', onPress: router.back }}
          />
        </View>
      );
    }
    return (
      <>
        <FlatList
          data={comments}
          keyExtractor={(item) => item.id}
          renderItem={renderComment}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <AuthorRow author={answer.user} time={formatTimeAgo(answer.timestamp)}>
                <ModerationActions
                  currentUserId={user?.id}
                  authorId={answer.userId}
                  authorName={answer.user.name}
                  targetType="forum_answer"
                  targetId={answer.id}
                  reportTitle="Reportar respuesta"
                  onBlocked={() => router.back()}
                />
              </AuthorRow>
              <AppText>{answer.content}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isLiked ? 'Quitar me gusta' : 'Dar me gusta'}
                accessibilityState={{ selected: isLiked }}
                onPress={toggleLike}
                style={({ pressed }) => [styles.like, pressed && styles.pressed]}
              >
                <Ionicons
                  name={isLiked ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isLiked ? colors.primary : colors.text}
                />
                <AppText variant="label">{answer.likes || 0}</AppText>
              </Pressable>
              <AppText variant="headline" accessibilityRole="header">
                Comentarios ({comments.length})
              </AppText>
            </View>
          }
          ListEmptyComponent={renderNoComments()}
        />
        <MessageBar
          label="Tu comentario"
          placeholder="Escribe un comentario"
          value={reply.text}
          onChangeText={reply.setText}
          maxLength={1000}
          onSend={reply.submit}
          sendLabel="Enviar comentario"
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
      <ScreenHeader title="Respuesta" onBack={router.back} />
      <MaxWidthContainer>{renderContent()}</MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center' },
  list: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.lg, paddingTop: spacing.sm },
  card: { gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.75 },
  like: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  commentsError: { minHeight: 260 },
});
