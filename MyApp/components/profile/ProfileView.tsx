import React from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '../../context/UserContext';
import { useProfile } from '../../hooks/useProfile';
import { logError } from '../../services/monitoring';
import { colors, radius, spacing } from '../../theme';
import { shortDate } from '../../utils/chatTime';
import { profileStatusRow, type ProfileStatusRow } from '../../utils/universities';
import MaxWidthContainer from '../MaxWidthContainer';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import FullScreenModal from '../common/FullScreenModal';
import InviteCard from '../feed/InviteCard';
import ModerationActions from '../moderation/ModerationActions';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';
import LinkRow from '../ui/LinkRow';
import Photo from '../ui/Photo';
import Skeleton, { SkeletonGroup } from '../ui/Skeleton';
import FriendshipActions from './FriendshipActions';
import PlaceStamps from './PlaceStamps';
import ProfileCover from './ProfileCover';
import ProfileEditForm from './ProfileEditForm';
import UniversityPill from './UniversityPill';

type Props = {
  /** Sin él se muestra el perfil propio. */
  userId?: string;
  /** Botón de la izquierda, sobre la portada. */
  left: React.ReactNode;
  /** Botones extra a la derecha, sobre la portada. */
  actions?: React.ReactNode;
  /** Espacio al final, p. ej. el de la barra de abajo. */
  bottomSpace?: number;
  onBlocked?: () => void;
};

const plural = (count: number, one: string, many: string) => ({ count, label: count === 1 ? one : many });

/** Perfil propio o ajeno: portada, números, sellos de sus lugares y sus postales. */
export default function ProfileView({ userId, left, actions, bottomSpace = 0, onBlocked }: Props) {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { user, refreshProfile: refreshSessionProfile } = useUser();
  const currentUserId = user?.id ?? null;
  const targetUserId = userId ?? currentUserId ?? '';
  const view = useProfile(targetUserId, currentUserId);
  const { profile, posts, places, isOwnProfile, university } = view;
  const isGuest = !!user?.is_anonymous;

  // El encabezado de las otras pestañas usa la foto de la sesión.
  const changePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (!result.canceled && result.assets?.length) view.updatePhoto(result.assets[0].uri, refreshSessionProfile);
    } catch (error) {
      logError('Error selecting image', error);
      Alert.alert('Error', 'No se pudo seleccionar la imagen');
    }
  };

  const bar = (
    <View style={[styles.bar, { top: top + spacing.sm }]} pointerEvents="box-none">
      {left}
      <View style={styles.actions}>
        {actions}
        {profile && isOwnProfile && (
          <IconButton
            testID="profile-edit"
            icon="create-outline"
            variant="glass"
            accessibilityLabel="Editar perfil"
            onPress={() => view.setEditing(true)}
          />
        )}
        {profile && !isOwnProfile && (
          <ModerationActions
            currentUserId={currentUserId}
            authorId={targetUserId}
            authorName={profile.name}
            targetType="user"
            targetId={targetUserId}
            reportTitle="Reportar usuario"
            color={colors.text}
            onBlocked={onBlocked}
            style={styles.moderation}
          />
        )}
      </View>
    </View>
  );

  if (view.loading) {
    return (
      <View style={styles.screen}>
        <SkeletonGroup label="Cargando perfil" testID="profile-loading" style={styles.skeleton}>
          <Skeleton height={440} rounded="card" />
          <Skeleton height={104} />
          <Skeleton height={240} />
        </SkeletonGroup>
        {bar}
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.screen, styles.centered]} testID={view.error ? 'profile-error' : undefined}>
        {view.error ? (
          <ErrorState message={view.error} onRetry={view.reload} />
        ) : (
          <EmptyState testID="profile-empty" icon="person-outline" message="No encontramos este perfil." />
        )}
        {bar}
      </View>
    );
  }

  const requestUniversity = (name = profile.university) =>
    router.push({ pathname: '/extra/requestUniversity', params: name && !profile.campusId ? { name } : {} });

  const openStatus: Record<ProfileStatusRow['opens'], () => void> = {
    request: () => router.push('/extra/universityRequest'),
    requestForm: () => requestUniversity(),
    verify: () => router.push('/extra/verifyUniversity'),
    editProfile: () => view.setEditing(true),
  };
  const statusRow =
    university?.own && !isGuest
      ? profileStatusRow({ ...university.own, campusId: profile.campusId, university: profile.university })
      : null;

  const explainBadge = () =>
    Alert.alert(
      'Correo verificado',
      `${profile.name?.trim().split(/\s+/)[0] || 'Esta persona'} confirmó un correo de ${university?.badge} en los últimos 12 meses. ` +
        'Foreign no comprueba su identidad ni su inscripción.',
    );
  const inReview = university?.own?.request?.status === 'in_review';
  const badges = (university?.badge || inReview) && (
    <View style={styles.badges}>
      {!!university?.badge && (
        <UniversityPill
          icon="shield-checkmark"
          color={colors.primary}
          label={`Correo verificado · ${university.badge}`}
          accessibilityLabel={`Correo verificado, ${university.badge}. ${isOwnProfile ? 'Ver mi verificación' : 'Qué significa'}`}
          onPress={isOwnProfile ? openStatus.verify : explainBadge}
          testID="profile-badge"
        />
      )}
      {inReview && (
        <UniversityPill
          icon="time-outline"
          label="En revisión · Solo tú lo ves"
          accessibilityLabel="Tu universidad está en revisión. Solo tú lo ves. Ver mi solicitud"
          onPress={openStatus.request}
          testID="profile-in-review"
        />
      )}
    </View>
  );

  const stats = [
    plural(posts.length, 'postal', 'postales'),
    ...(view.friendCount === undefined ? [] : [plural(view.friendCount, 'amigo', 'amigos')]),
    plural(places.length, 'lugar', 'lugares'),
  ];

  return (
    <View style={styles.screen}>
      <MaxWidthContainer style={styles.fullBleed}>
        <FlatList
          testID="profile-list"
          data={posts}
          keyExtractor={(post) => post.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={[styles.list, { paddingBottom: (bottomSpace || bottom) + spacing.lg }]}
          refreshControl={
            <RefreshControl
              refreshing={view.refreshing}
              onRefresh={view.refreshProfile}
              tintColor={colors.primary}
              progressViewOffset={top}
            />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <ProfileCover
                profile={profile}
                photo={posts[0]?.image}
                onChangePhoto={isOwnProfile ? changePhoto : undefined}
                badges={badges}
              />
              <View style={styles.stats}>
                {stats.map(({ count, label }) => (
                  <View key={label} style={styles.stat} accessible accessibilityLabel={`${count} ${label}`}>
                    <AppText variant="title">{count}</AppText>
                    <AppText variant="detail" color={colors.textMuted}>{label}</AppText>
                  </View>
                ))}
              </View>
              {statusRow && (
                <View style={styles.status}>
                  <LinkRow
                    icon={statusRow.icon}
                    tone={statusRow.tone}
                    title={statusRow.title}
                    text={statusRow.text}
                    onPress={openStatus[statusRow.opens]}
                    testID="profile-university-status"
                  />
                </View>
              )}
              {!isOwnProfile && (
                <FriendshipActions
                  status={view.friendStatus}
                  onAdd={view.sendRequest}
                  onAccept={view.acceptRequest}
                  onReject={view.rejectRequest}
                  onRemove={view.removeFromFriends}
                />
              )}
              <PlaceStamps places={places} />
            </View>
          }
          ListEmptyComponent={
            isOwnProfile ? (
              <View style={styles.invite}>
                <InviteCard
                  testID="profile-no-posts"
                  title="Manda tu primera postal"
                  message="Tu foto más reciente será la portada de tu perfil."
                  actionLabel="Mandar postal"
                  onPress={() => router.push('/extra/createPost')}
                />
              </View>
            ) : (
              <EmptyState testID="profile-no-posts" icon="images-outline" message="Todavía no manda postales." />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`profile-post-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Ver postal del ${shortDate(new Date(item.createdAt).getTime())}`}
              style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
              onPress={() => router.push(`/extra/post?id=${item.id}`)}
            >
              <Photo source={item.image} rounded="photo" style={styles.photo} />
            </Pressable>
          )}
        />
      </MaxWidthContainer>
      {bar}

      <FullScreenModal
        testID="profile-edit-form"
        visible={view.editing}
        title="Editar perfil"
        onClose={() => view.setEditing(false)}
      >
        <ProfileEditForm
          profile={profile}
          onSave={async (updates) => {
            await view.updateProfile(updates);
            await refreshSessionProfile();
          }}
          onCancel={() => view.setEditing(false)}
          onRequestUniversity={
            isGuest
              ? undefined
              : (name) => {
                  view.setEditing(false);
                  requestUniversity(name || undefined);
                }
          }
        />
      </FullScreenModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  /** La portada llega a los bordes; lo demás pone su propio margen. */
  fullBleed: { paddingHorizontal: 0 },
  centered: { justifyContent: 'center' },
  skeleton: { gap: spacing.lg },
  bar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  moderation: { borderRadius: radius.full, backgroundColor: colors.glass },
  list: { gap: spacing.md },
  header: { gap: spacing.xl, paddingBottom: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  status: { paddingHorizontal: spacing.lg },
  stats: { flexDirection: 'row', paddingHorizontal: spacing.lg },
  stat: { flex: 1, alignItems: 'center' },
  invite: { paddingHorizontal: spacing.lg },
  row: { gap: spacing.md, paddingHorizontal: spacing.lg },
  /** Con número impar de postales, la última no se estira a todo el ancho. */
  cell: { flex: 1, maxWidth: '50%' },
  photo: { aspectRatio: 0.8 },
  pressed: { opacity: 0.75 },
});
