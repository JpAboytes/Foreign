import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import LoadFailure from '../../components/common/LoadFailure';
import ReplyRow from '../../components/feed/ReplyRow';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import IconButton from '../../components/ui/IconButton';
import MessageBar from '../../components/ui/MessageBar';
import Postcard from '../../components/ui/Postcard';
import { useUser } from '../../context/UserContext';
import { useComments } from '../../hooks/useComments';
import { useModeration } from '../../hooks/useModeration';
import { usePost } from '../../hooks/usePost';
import type { Comment } from '../../services/commentService';
import type { ReportTarget } from '../../services/moderationService';
import { logError } from '../../services/monitoring';
import { deletePost } from '../../services/postService';
import { colors, spacing } from '../../theme';
import { postDay } from '../../utils/itinerary';
import { formatOrigin } from '../../utils/profileOptions';

/** Alto máximo de la foto, para que en tabletas no llene la pantalla. */
const PHOTO_MAX = 520;
/** Tope de la columna `comments.text`. */
const REPLY_MAX = 1000;

/** Una postal con sus respuestas. `reply=1` abre el teclado para contestar. */
export default function PostScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const { id, reply } = useLocalSearchParams<{ id: string; reply?: string }>();
  const { user, userProfile } = useUser();
  const { post, loading, error, reload } = usePost(id, user?.id);
  const replies = useComments(post?.id, user?.id, userProfile);
  const { openReportMenu, confirmBlock } = useModeration(user?.id);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/feed'));
  const openProfile = (uid: string) => router.push(`/extra/friendProfile?uid=${uid}`);

  const own = post?.userId === user?.id;
  const authorName = post?.user?.name ?? 'Usuario';
  const origin = formatOrigin(post?.user ?? {});
  const university = post?.user?.university;
  const route = [origin && `De ${origin}`, university && (origin ? `a ${university}` : university)]
    .filter(Boolean)
    .join(' ');

  const openMenu = (
    title: string,
    target: { type: ReportTarget; id: string; report: string },
    author: { id: string; name: string },
    onBlocked: () => void
  ) =>
    Alert.alert(title, '¿Qué quieres hacer?', [
      { text: 'Reportar', onPress: () => openReportMenu(target.type, target.id, target.report) },
      { text: 'Bloquear usuario', style: 'destructive', onPress: () => confirmBlock(author.id, author.name, onBlocked) },
      { text: 'Cancelar', style: 'cancel' },
    ]);

  const confirmDelete = () =>
    Alert.alert('Borrar postal', 'Se borra con todas sus respuestas y no se puede recuperar.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePost(id);
            // Si ya salió de aquí, no hay que cerrarle otra pantalla.
            if (navigation.isFocused()) goBack();
          } catch (e) {
            logError('Error al borrar la postal', e);
            Alert.alert('Error', 'No pudimos borrar la postal. Intenta de nuevo.');
          }
        },
      },
    ]);

  const renderReply = (comment: Comment) => (
    <ReplyRow
      key={comment.id}
      reply={comment}
      onOpenAuthor={() => openProfile(comment.user.id)}
      onOpenMenu={
        comment.id && comment.user.id !== user?.id
          ? () =>
              openMenu(
                `Respuesta de ${comment.user.name}`,
                { type: 'comment', id: comment.id!, report: 'Reportar respuesta' },
                comment.user,
                // Si también es de quien mandó la postal, ya no hay qué ver aquí.
                () => (comment.user.id === post?.userId ? goBack() : replies.hideAuthor(comment.user.id))
              )
          : undefined
      }
    />
  );

  const renderReplies = () => {
    // Si falla al actualizar, las que ya se veían se quedan.
    if (replies.comments.length > 0) {
      return (
        <>
          {!!replies.error && (
            <LoadFailure text="No pudimos actualizar las respuestas." onRetry={replies.reload} testID="post-replies-stale" />
          )}
          {replies.comments.map(renderReply)}
        </>
      );
    }
    if (replies.loading) return <CardListSkeleton label="Cargando respuestas" height={56} count={2} rounded="photo" />;
    if (replies.error) return <ErrorState message={replies.error} onRetry={replies.reload} />;
    return (
      <AppText color={colors.textMuted} style={styles.centered}>
        {own ? 'Todavía nadie te contesta.' : 'Sé quien conteste primero.'}
      </AppText>
    );
  };

  const renderBody = () => {
    if (loading) return <CardListSkeleton testID="post-loading" label="Cargando postal" height={480} count={1} />;
    if (error && !post) return <ErrorState message={error} onRetry={reload} />;
    if (!post) {
      return (
        <View style={styles.gone}>
          <EmptyState
            testID="post-gone"
            icon="image-outline"
            message="Esta postal ya no está disponible."
            action={{ label: 'Regresar', onPress: goBack }}
          />
        </View>
      );
    }
    return (
      <>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Postcard
            image={post.image}
            text={post.caption}
            photoHeight={Math.min(width * 1.1, PHOTO_MAX)}
            author={{ name: authorName, photo: post.user?.photo, detail: [postDay(post), route].filter(Boolean).join(' · ') }}
            action={
              !own && (
                <Button
                  title="Perfil"
                  accessibilityLabel={`Ver el perfil de ${authorName}`}
                  variant="dark"
                  onPress={() => openProfile(post.userId)}
                />
              )
            }
          />
          {renderReplies()}
        </ScrollView>
        <View style={{ paddingBottom: bottom }}>
          <AppText variant="caption" color={colors.textMuted} style={styles.centered}>
            Tu respuesta la ven todos
          </AppText>
          <MessageBar
            label="Tu respuesta, la ven todos"
            placeholder={own ? 'Escribe una respuesta' : `Contéstale a ${authorName.split(' ')[0]}`}
            value={replies.newComment}
            onChangeText={replies.setNewComment}
            onSend={replies.handleAddComment}
            sendLabel="Enviar respuesta"
            inputTestID="post-reply-input"
            sendTestID="post-reply-send"
            maxLength={REPLY_MAX}
            autoFocus={reply === '1'}
          />
        </View>
      </>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={-bottom}
    >
      <MaxWidthContainer>
        <ScreenHeader
          title={!post ? 'Postal' : own ? 'Tu postal' : `Postal de ${authorName}`}
          onBack={goBack}
          action={
            post &&
            (own ? (
              <IconButton icon="trash-outline" accessibilityLabel="Borrar postal" testID="post-delete" onPress={confirmDelete} />
            ) : (
              <IconButton
                icon="ellipsis-horizontal"
                accessibilityLabel="Opciones de la postal"
                testID="post-menu"
                onPress={() =>
                  openMenu(
                    `Postal de ${authorName}`,
                    { type: 'post', id: post.id, report: 'Reportar postal' },
                    { id: post.userId, name: authorName },
                    goBack
                  )
                }
              />
            ))
          }
        />
        {renderBody()}
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.lg },
  gone: { flex: 1, justifyContent: 'center' },
  centered: { textAlign: 'center' },
});
