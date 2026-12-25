import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import ModerationActions from '../../components/moderation/ModerationActions';
import Notice from '../../components/raites/Notice';
import PersonRow from '../../components/raites/PersonRow';
import RaiteScene, { GlassLabel, GlassPill } from '../../components/raites/RaiteScene';
import SafetySheet from '../../components/raites/SafetySheet';
import { whenRaitesEnabled } from '../../components/raites/whenRaitesEnabled';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';
import Sheet from '../../components/ui/Sheet';
import Skeleton, { SkeletonGroup } from '../../components/ui/Skeleton';
import { useUser } from '../../context/UserContext';
import { useRaiteDetail } from '../../hooks/useRaiteDetail';
import { useRaiteSafety } from '../../hooks/useRaiteSafety';
import { logError } from '../../services/monitoring';
import { RaiteError, type RaiteDetail, type RaitePerson } from '../../services/raiteTripService';
import { colors, spacing } from '../../theme';
import { formatDeparture } from '../../utils/raiteDates';
import { raiteState, tripSummary, type RaiteState } from '../../utils/raiteDetails';
import { firstName, raiteErrorMessage, seatsLabel } from '../../utils/raiteMessages';

function RaiteDetailScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { raiteId, published } = useLocalSearchParams<{ raiteId?: string; published?: string }>();
  const { user } = useUser();
  const { detail, loading, error, busy, load, reload, request, respond, cancelMySeat, cancelTrip } = useRaiteDetail(
    raiteId,
    user?.id,
  );
  const { guard, sheet } = useRaiteSafety(user?.id);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const attempt = async (operation: () => Promise<void>) => {
    setProblem(null);
    try {
      await operation();
    } catch (e) {
      if (!(e instanceof RaiteError)) logError('Error en el raite', e);
      if (e instanceof RaiteError && e.status === 'not_verified') router.push('/extra/verifyUniversity');
      setProblem(raiteErrorMessage(e));
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    setProblem(null);
    await load();
    setRefreshing(false);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/extra/raites'));
  const openRaites = () => router.navigate('/extra/raites');
  const openProfile = (person: RaitePerson) =>
    router.push({ pathname: '/extra/friendProfile', params: { uid: person.id } });
  const openChat = (person: RaitePerson) =>
    router.push({ pathname: '/extra/chat', params: { friendId: person.id, friendName: person.name } });

  const backButton = (
    <IconButton icon="arrow-back" variant="glass" accessibilityLabel="Regresar" onPress={goBack} testID="raite-back" />
  );

  if (loading || !detail) {
    return (
      <View style={[styles.screen, { paddingTop: top + spacing.sm }]}>
        <MaxWidthContainer>
          <View style={styles.bar}>{backButton}</View>
          {loading ? (
            <SkeletonGroup label="Cargando el raite" testID="raite-loading" style={styles.body}>
              <Skeleton height={320} rounded="card" />
              <Skeleton height={72} rounded="card" />
              <Skeleton height={56} rounded="full" />
            </SkeletonGroup>
          ) : error ? (
            <View style={styles.fill} testID="raite-error">
              <ErrorState message={error} onRetry={reload} />
            </View>
          ) : (
            <View style={[styles.fill, styles.centered]}>
              <EmptyState
                icon="car-outline"
                testID="raite-unavailable"
                message="Este raite ya no está disponible."
                action={{ label: 'Buscar otro raite', onPress: openRaites }}
              />
            </View>
          )}
        </MaxWidthContainer>
      </View>
    );
  }

  const { trip, seats } = detail;
  const state = raiteState(detail, user?.id);
  const driving = trip.driver.id === user?.id;
  const requests = seats.filter((seat) => seat.status === 'pending');
  const passengers = seats.filter((seat) => seat.status === 'accepted');
  const canShare = driving ? state === 'driving' : state === 'accepted';

  const share = () =>
    Share.share({ message: tripSummary(trip) }).catch((e) => logError('Error compartiendo el viaje', e));

  const confirmCancel = () => {
    setConfirming(false);
    void attempt(driving ? cancelTrip : cancelMySeat);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + spacing.xl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            progressViewOffset={top}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <RaiteScene
          trip={trip}
          size="large"
          style={[styles.hero, { paddingTop: top + spacing.sm }]}
          top={
            <>
              {backButton}
              <View style={styles.heroActions}>
                {!driving && (
                  <GlassPill>
                    <ModerationActions
                      currentUserId={user?.id}
                      authorId={trip.driver.id}
                      authorName={trip.driver.name}
                      targetType="raite"
                      targetId={trip.id}
                      reportTitle="Reportar raite"
                      onBlocked={goBack}
                      style={styles.moderation}
                    />
                  </GlassPill>
                )}
                <GlassLabel
                  text={
                    driving
                      ? `${trip.seats - trip.seatsTaken} de ${trip.seats} libres`
                      : seatsLabel(trip.seats - trip.seatsTaken)
                  }
                />
              </View>
            </>
          }
        />
        <MaxWidthContainer style={styles.body}>
          <View>
            <AppText variant="caption" color={colors.textMuted}>
              Sale
            </AppText>
            <AppText variant="headline" testID="raite-departure">
              {formatDeparture(trip.departsAt, trip.departureTz, true)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Hora de {trip.origin}
            </AppText>
          </View>

          {published === '1' && state === 'driving' && requests.length + passengers.length === 0 && (
            <Notice
              icon="checkmark-circle-outline"
              tone="good"
              title="Tu raite ya está publicado"
              text="Te avisamos cuando alguien pida lugar."
            />
          )}
          <StateNotice state={state} driver={trip.driver} />
          {(problem ?? error) && (
            <Notice
              icon="alert-circle-outline"
              tone="bad"
              title={(problem ?? error) as string}
              testID="raite-problem"
            />
          )}

          {!!trip.notes && (
            <View style={styles.group}>
              <AppText variant="label" color={colors.textMuted}>
                Notas
              </AppText>
              <AppText>{trip.notes}</AppText>
            </View>
          )}

          {!driving && (
            <PersonRow
              person={trip.driver}
              detail={`Correo de ${trip.university} verificado`}
              onPress={() => openProfile(trip.driver)}
              action={
                state === 'accepted' || (state === 'departed' && detail.mySeat === 'accepted') ? (
                  <IconButton
                    icon="chatbubble-outline"
                    accessibilityLabel={`Abrir chat con ${trip.driver.name}`}
                    onPress={() => openChat(trip.driver)}
                    style={styles.chat}
                    testID="raite-chat"
                  />
                ) : undefined
              }
            />
          )}

          {driving && state === 'driving' && requests.length > 0 && (
            <View style={styles.group}>
              <AppText variant="headline" accessibilityRole="header">
                Solicitudes ({requests.length})
              </AppText>
              {requests.map(({ passenger }) => (
                <PersonRow
                  key={passenger.id}
                  person={passenger}
                  detail={`Correo de ${trip.university} verificado`}
                  onPress={() => openProfile(passenger)}
                >
                  <View style={styles.answers}>
                    <Button
                      title="Rechazar"
                      variant="secondary"
                      disabled={busy}
                      accessibilityLabel={`Rechazar a ${passenger.name}`}
                      onPress={() => attempt(() => respond(passenger.id, false))}
                      style={styles.answer}
                      testID={`raite-reject-${passenger.id}`}
                    />
                    <Button
                      title="Aceptar"
                      disabled={busy || trip.seatsTaken >= trip.seats}
                      accessibilityLabel={`Aceptar a ${passenger.name}`}
                      onPress={() => attempt(() => respond(passenger.id, true))}
                      style={styles.answer}
                      testID={`raite-accept-${passenger.id}`}
                    />
                  </View>
                </PersonRow>
              ))}
              {trip.seatsTaken >= trip.seats && (
                <AppText variant="caption" color={colors.textMuted}>
                  Ya no te quedan lugares para aceptar a alguien más.
                </AppText>
              )}
            </View>
          )}

          {driving && passengers.length > 0 && (
            <View style={styles.group}>
              <AppText variant="headline" accessibilityRole="header">
                Pasajeros ({passengers.length})
              </AppText>
              {passengers.map(({ passenger }) => (
                <PersonRow
                  key={passenger.id}
                  person={passenger}
                  detail="Tiene lugar"
                  onPress={() => openProfile(passenger)}
                  action={
                    <IconButton
                      icon="chatbubble-outline"
                      accessibilityLabel={`Abrir chat con ${passenger.name}`}
                      onPress={() => openChat(passenger)}
                      style={styles.chat}
                      testID={`raite-chat-${passenger.id}`}
                    />
                  }
                />
              ))}
            </View>
          )}

          <View style={styles.actions}>
            {(state === 'open' || state === 'full') && (
              <>
                <AppText variant="caption" color={colors.textMuted}>
                  El punto de encuentro lo acuerdan por chat cuando te acepten.
                </AppText>
                <Button
                  title="Pedir lugar"
                  size="large"
                  loading={busy}
                  disabled={state === 'full'}
                  onPress={() => attempt(() => guard(() => attempt(request)))}
                  testID="raite-request"
                />
              </>
            )}
            {state === 'accepted' && (
              <Button
                title="Abrir chat"
                icon="chatbubble-outline"
                size="large"
                onPress={() => openChat(trip.driver)}
                testID="raite-open-chat"
              />
            )}
            {canShare && (
              <Button
                title="Compartir mi viaje"
                icon="share-outline"
                size="large"
                variant="secondary"
                onPress={share}
                testID="raite-share"
              />
            )}
            {!driving && SEARCH_AGAIN.includes(state) && (
              <Button title="Buscar otro raite" size="large" onPress={openRaites} testID="raite-search" />
            )}
            {(state === 'pending' || state === 'accepted' || state === 'driving') && (
              <Button
                title={CANCEL_LABEL[state]}
                size="large"
                variant="secondary"
                loading={busy}
                onPress={() => setConfirming(true)}
                testID="raite-cancel"
              />
            )}
          </View>
        </MaxWidthContainer>
      </ScrollView>

      <Sheet
        visible={confirming}
        title={driving ? '¿Cancelar este raite?' : state === 'pending' ? '¿Cancelar tu solicitud?' : '¿Cancelar tu lugar?'}
        onClose={() => setConfirming(false)}
        testID="raite-confirm"
      >
        <AppText>{cancelConsequence(detail, driving)}</AppText>
        <Button
          title={driving ? 'Conservar raite' : 'No, conservarlo'}
          size="large"
          onPress={() => setConfirming(false)}
          testID="raite-keep"
        />
        <Button
          title={driving ? 'Sí, cancelar raite' : 'Sí, cancelar'}
          size="large"
          variant="secondary"
          onPress={confirmCancel}
          testID="raite-confirm-cancel"
        />
      </Sheet>
      <SafetySheet {...sheet} />
    </View>
  );
}

export default whenRaitesEnabled(RaiteDetailScreen);

const SEARCH_AGAIN: RaiteState[] = ['rejected', 'seat_cancelled', 'cancelled', 'departed', 'full'];
const CANCEL_LABEL = { pending: 'Cancelar solicitud', accepted: 'Cancelar mi lugar', driving: 'Cancelar raite' };

const cancelConsequence = ({ trip, seats, mySeat }: RaiteDetail, driving: boolean): string => {
  if (!driving) {
    const notice = mySeat === 'accepted' ? `Le avisaremos a ${firstName(trip.driver.name)}. ` : '';
    return `${notice}Ya no podrás pedir lugar en este raite.`;
  }
  const accepted = seats.filter((seat) => seat.status === 'accepted').length;
  if (accepted === 0) return 'No se puede deshacer.';
  return `Le avisaremos a ${accepted === 1 ? 'tu pasajero' : `tus ${accepted} pasajeros`}. No se puede deshacer.`;
};

function StateNotice({ state, driver }: { state: RaiteState; driver: RaitePerson }) {
  const name = firstName(driver.name);
  switch (state) {
    case 'pending':
      return <Notice icon="time-outline" title="Esperando respuesta" text={`Te avisamos cuando ${name} conteste.`} testID="raite-state" />;
    case 'accepted':
      return (
        <Notice
          icon="checkmark-circle-outline"
          tone="good"
          title="Tienes lugar"
          text={`${name} aceptó tu solicitud. Acuerden por chat el punto de encuentro, en un lugar público.`}
          testID="raite-state"
        />
      );
    case 'rejected':
      return <Notice icon="close-circle-outline" tone="bad" title={`${name} no pudo darte lugar. Busca otro raite.`} testID="raite-state" />;
    case 'seat_cancelled':
      return <Notice icon="close-circle-outline" title="Cancelaste tu lugar en este raite." testID="raite-state" />;
    case 'cancelled':
      return <Notice icon="close-circle-outline" tone="bad" title="Este raite se canceló." testID="raite-state" />;
    case 'departed':
      return <Notice icon="car-outline" title="Este raite ya salió." testID="raite-state" />;
    case 'full':
      return <Notice icon="people-outline" title="Ya no hay lugares en este raite." testID="raite-state" />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  bar: { paddingHorizontal: spacing.xl },
  hero: { minHeight: 400 },
  heroActions: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
  moderation: { paddingHorizontal: spacing.md },
  body: { gap: spacing.xl, padding: spacing.xl },
  group: { gap: spacing.md },
  chat: { backgroundColor: colors.surfaceRaised },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  answer: { flexGrow: 1 },
  actions: { gap: spacing.md },
});
