import React, { useCallback, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import AdultSheet from '../../components/roomies/AdultSheet';
import InfoRow from '../../components/roomies/InfoRow';
import MatchLevelBadge from '../../components/roomies/MatchLevelBadge';
import SafetyNotice from '../../components/roomies/SafetyNotice';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import IconButton from '../../components/ui/IconButton';
import Person from '../../components/ui/Person';
import Photo from '../../components/ui/Photo';
import InfoTag from '../../components/roomies/InfoTag';
import { useUser } from '../../context/UserContext';
import { useAdultGate } from '../../hooks/useAdultGate';
import { useModeration } from '../../hooks/useModeration';
import { useRoomieDetail } from '../../hooks/useRoomieDetail';
import { trackListingContact, type HousingListing, type RoommateMatch } from '../../services/housingService';
import { colors, radius, spacing } from '../../theme';
import {
  contactDraft,
  describeListingState,
  formatAvailability,
  formatPrice,
  HABIT_QUESTIONS,
  isListingAvailable,
  joinLabels,
  LISTING_KIND_LABELS,
  LISTING_SERVICE_LABELS,
  LIVING_PREFERENCE_LABELS,
  type Habit,
} from '../../utils/housing';

const PHOTO_HEIGHT = 420;

const habitNames = (habits: Habit[]): string => joinLabels(habits.map((habit) => HABIT_QUESTIONS[habit].label));

const detailTags = (listing: HousingListing): string[] => [
  formatAvailability(listing.availableFrom),
  ...(listing.minStayMonths
    ? [`Mínimo ${listing.minStayMonths} ${listing.minStayMonths === 1 ? 'mes' : 'meses'}`]
    : []),
  ...(listing.furnished ? ['Amueblado'] : []),
  ...(listing.services.length > 0
    ? [`Incluye ${joinLabels(listing.services.map((s) => LISTING_SERVICE_LABELS[s])).toLowerCase()}`]
    : []),
  ...(listing.livingPreference
    ? [`Prefiere compartir con ${LIVING_PREFERENCE_LABELS[listing.livingPreference].toLowerCase()}`]
    : []),
];

function Photos({ listing, onBack }: { listing: HousingListing; onBack: () => void }) {
  const { top } = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const photos = listing.photos.filter((photo) => photo.url);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.photos}>
      {width > 0 && (
        <FlatList
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={photos}
          keyExtractor={(photo) => photo.path}
          onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => (
            <Photo
              source={{ uri: item.url, cacheKey: item.path }}
              alt={`Foto ${i + 1} de ${photos.length}`}
              rounded="none"
              style={{ width, height: PHOTO_HEIGHT }}
            />
          )}
        />
      )}
      <View style={[styles.photoBar, { top: top + spacing.sm }]} pointerEvents="box-none">
        <IconButton icon="chevron-back" variant="glass" accessibilityLabel="Regresar" onPress={onBack} />
        <InfoTag tone="glass" label={`Foto ${index + 1} de ${photos.length}`} />
      </View>
    </View>
  );
}

function Compatibility({ match }: { match: RoommateMatch }) {
  return (
    <View style={styles.panel} testID="roomie-match">
      <MatchLevelBadge level={match.level} />
      {match.matches.length > 0 && (
        <InfoRow icon="checkmark" title="Coinciden" text={habitNames(match.matches)} />
      )}
      {match.similar.length > 0 && (
        <InfoRow icon="swap-horizontal" color={colors.text} title="Se parecen" text={habitNames(match.similar)} />
      )}
      {match.clashes.length > 0 && (
        <InfoRow icon="close" color={colors.pink} title="Chocan" text={habitNames(match.clashes)} />
      )}
      <AppText variant="caption" color={colors.textMuted}>
        No mostramos las respuestas de ninguna de las dos personas.
      </AppText>
    </View>
  );
}

export default function RoomieDetailScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const { user, userProfile } = useUser();
  const { listing, match, hasHabits, loading, error, load, reload } = useRoomieDetail(
    listingId,
    user?.id,
    !!userProfile?.isAdmin
  );
  const { guard, checking, sheet } = useAdultGate(user?.id);
  const { openReportMenu, confirmBlock } = useModeration(user?.id);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/extra/roomies'));

  // Si falla al actualizar, el anuncio que ya se veía se queda.
  if (loading || !listing) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Publicación" onBack={goBack} />
        <MaxWidthContainer>
          {loading ? (
            <CardListSkeleton label="Cargando publicación" height={PHOTO_HEIGHT} count={2} testID="roomie-loading" />
          ) : error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : (
            <EmptyState
              testID="roomie-unavailable"
              icon="eye-off-outline"
              message="Esta publicación ya no está disponible."
              action={{ label: 'Ver otras', onPress: () => router.dismissTo('/extra/roomies') }}
            />
          )}
        </MaxWidthContainer>
      </View>
    );
  }

  const isOwn = listing.ownerId === user?.id;
  const available = isListingAvailable(listing);
  const name = listing.owner?.name ?? 'Usuario';
  const firstName = name.split(' ')[0];
  const ownerDetail = [
    listing.owner?.campusLabel,
    listing.owner?.originState && `es de ${listing.owner.originState}`,
  ].filter(Boolean).join(', ');

  const contact = () =>
    guard(() => {
      trackListingContact();
      router.push({
        pathname: '/extra/chat',
        params: { friendId: listing.ownerId, friendName: name, draft: contactDraft(listing.kind, listing.zone) },
      });
    });

  return (
    <View style={styles.screen}>
      {!listing.photos.some((photo) => photo.url) && (
        <ScreenHeader title={LISTING_KIND_LABELS[listing.kind]} onBack={goBack} />
      )}
      <MaxWidthContainer>
        <ScrollView contentContainerStyle={{ paddingBottom: bottom + spacing.xl }}>
          {listing.photos.some((photo) => photo.url) && <Photos listing={listing} onBack={goBack} />}
          <View style={styles.content}>
            {!available && <InfoTag tone="bad" label={describeListingState(listing)} />}
            <View>
              <AppText variant="label" color={colors.primary}>
                {LISTING_KIND_LABELS[listing.kind]}
              </AppText>
              <AppText variant="display" accessibilityRole="header">
                {formatPrice(listing.kind, listing.priceMxn)}
              </AppText>
              <AppText>{`${listing.zone}, cerca de ${listing.campusLabel}`}</AppText>
            </View>
            <View style={styles.tags}>
              {detailTags(listing).map((label) => (
                <InfoTag key={label} label={label} />
              ))}
            </View>
            {!!listing.description && <AppText>{listing.description}</AppText>}

            {isOwn ? (
              <Button
                title="Administrar mis anuncios"
                size="large"
                onPress={() => router.dismissTo('/extra/myRoomies')}
                testID="roomie-manage"
              />
            ) : (
              <>
                <View style={styles.owner}>
                  <Person name={name} photo={listing.owner?.photoUrl} detail={ownerDetail} style={styles.grow} />
                  <Button
                    title="Ver perfil"
                    variant="secondary"
                    accessibilityLabel={`Ver perfil de ${name}`}
                    onPress={() => router.push(`/extra/friendProfile?uid=${listing.ownerId}`)}
                  />
                </View>
                {match && <Compatibility match={match} />}
                {hasHabits === false && (
                  <View style={styles.panel} testID="roomie-habits-invite">
                    <AppText>Contesta seis preguntas y ve qué tan compatibles son.</AppText>
                    <Button
                      title="Contestar mis hábitos"
                      variant="secondary"
                      onPress={() => router.push('/extra/roomieHabits')}
                    />
                  </View>
                )}
              </>
            )}
            <SafetyNotice />
            {!isOwn && (
              <>
                {available && (
                  <Button title={`Escribirle a ${firstName}`} size="large" loading={checking} onPress={contact} testID="roomie-contact" />
                )}
                <View style={styles.moderation}>
                  <Button
                    title="Reportar"
                    icon="flag-outline"
                    variant="secondary"
                    onPress={() => openReportMenu('housing_listing', listing.id, 'Reportar publicación')}
                    style={styles.moderationButton}
                    testID="roomie-report"
                  />
                  <Button
                    title="Bloquear"
                    icon="ban-outline"
                    variant="secondary"
                    accessibilityLabel={`Bloquear a ${name}`}
                    onPress={() => confirmBlock(listing.ownerId, name, goBack)}
                    style={styles.moderationButton}
                    testID="roomie-block"
                  />
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </MaxWidthContainer>
      <AdultSheet {...sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  photos: { height: PHOTO_HEIGHT },
  photoBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: { gap: spacing.lg, padding: spacing.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  owner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  grow: { flexGrow: 1, flexBasis: 160 },
  panel: { gap: spacing.md, padding: spacing.xl, borderRadius: radius.card, backgroundColor: colors.surface },
  moderation: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  moderationButton: { flexGrow: 1, flexBasis: 140 },
});
