import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import ModerationActions from '../../components/moderation/ModerationActions';
import PlanJoinSheets from '../../components/plans/PlanJoinSheets';
import PlanPeople from '../../components/plans/PlanPeople';
import { planImage } from '../../components/plans/planScenes';
import { whenPlansEnabled } from '../../components/plans/whenPlansEnabled';
import Notice from '../../components/ui/Notice';
import PersonRow from '../../components/raites/PersonRow';
import { GlassPill } from '../../components/raites/RaiteScene';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';
import Photo from '../../components/ui/Photo';
import Sheet from '../../components/ui/Sheet';
import Skeleton, { SkeletonGroup } from '../../components/ui/Skeleton';
import { useUser } from '../../context/UserContext';
import { usePlanDetail } from '../../hooks/usePlanDetail';
import { usePlanJoin } from '../../hooks/usePlanJoin';
import { logError } from '../../services/monitoring';
import { PlanError, type Plan, type PlanFailure, type PlanPerson } from '../../services/planService';
import { colors, spacing } from '../../theme';
import { formatPlanStart, isOtherTimeZone } from '../../utils/planDates';
import { attendeesLabel, categoryLabel, isChatClosed, placesLabel, planState, type PlanState } from '../../utils/planDetails';
import { isExpectedPlanError, planErrorMessage } from '../../utils/planMessages';

const HOUR_MS = 60 * 60 * 1000;
/** Rechazos que la pantalla ya explica con el estado del plan al recargar. */
const SHOWN_AS_STATE: PlanFailure[] = ['full', 'cancelled', 'started', 'removed', 'already_going', 'not_going', 'not_found'];

function PlanDetailScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { planId, published } = useLocalSearchParams<{ planId?: string; published?: string }>();
  const { user } = useUser();
  const { plan, friendIds, loading, error, busy, load, reload, leave, cancel, remove } = usePlanDetail(planId, user?.id);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PlanPerson | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const showProblem = useCallback((failure: unknown) => {
    if (failure instanceof PlanError && SHOWN_AS_STATE.includes(failure.status)) return;
    if (!isExpectedPlanError(failure)) logError('Error en el plan', failure);
    setProblem(planErrorMessage(failure));
  }, []);

  const onJoined = useCallback(
    async (_planId: string, failure: unknown) => {
      const current = await load();
      // Si se perdió la respuesta pero ya va, no es una falla.
      if (failure && current?.myStatus !== 'going') showProblem(failure);
    },
    [load, showProblem],
  );
  const { join, joiningId, safety, blocked } = usePlanJoin(user?.id, onJoined);

  const attempt = async (operation: () => Promise<void>) => {
    setProblem(null);
    try {
      await operation();
    } catch (failure) {
      showProblem(failure);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    setProblem(null);
    await load();
    setRefreshing(false);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/extra/planes'));
  const openPlans = () => router.dismissTo('/extra/planes');
  const openProfile = (person: PlanPerson) =>
    router.push({ pathname: '/extra/friendProfile', params: { uid: person.id } });

  const backButton = (
    <IconButton icon="arrow-back" variant="glass" accessibilityLabel="Regresar" onPress={goBack} testID="plan-back" />
  );

  if (loading || !plan) {
    return (
      <View style={[styles.screen, { paddingTop: top + spacing.sm }]}>
        <MaxWidthContainer>
          <View style={styles.bar}>{backButton}</View>
          {loading ? (
            <SkeletonGroup label="Cargando el plan" testID="plan-loading" style={styles.body}>
              <Skeleton height={240} rounded="card" />
              <Skeleton height={72} rounded="card" />
              <Skeleton height={56} rounded="full" />
            </SkeletonGroup>
          ) : error ? (
            <View style={styles.fill} testID="plan-error">
              <ErrorState message={error} onRetry={reload} />
            </View>
          ) : (
            <View style={[styles.fill, styles.centered]}>
              <EmptyState
                icon="calendar-outline"
                testID="plan-unavailable"
                message="Este plan ya no está disponible."
                action={{ label: 'Ver otros planes', onPress: openPlans }}
              />
            </View>
          )}
        </MaxWidthContainer>
      </View>
    );
  }

  const state = planState(plan, user?.id);
  const organizing = plan.organizer.id === user?.id;
  const inPlan = organizing || plan.myStatus === 'going';
  const others = Math.max(plan.attendeeCount - 1, 0);
  const chatOpen = !isChatClosed(plan);
  // «Sacar» también sirve después de la hora del plan: quita a la persona de la lista y del chat.
  const canRemove = organizing && plan.status === 'active';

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
        <Photo
          source={planImage(plan)}
          shade
          rounded="none"
          style={[styles.hero, { paddingTop: top + spacing.sm }]}
        >
          <View style={styles.heroTop}>
            {backButton}
            {state === 'organizing' && (
              <IconButton
                icon="create-outline"
                variant="glass"
                accessibilityLabel="Editar plan"
                onPress={() => router.push({ pathname: '/extra/publishPlan', params: { planId: plan.id } })}
                testID="plan-edit"
              />
            )}
            {!organizing && (
              <GlassPill>
                <ModerationActions
                  currentUserId={user?.id}
                  authorId={plan.organizer.id}
                  authorName={plan.organizer.name}
                  targetType="plan"
                  targetId={plan.id}
                  reportTitle="Reportar plan"
                  onBlocked={goBack}
                  style={styles.moderation}
                />
              </GlassPill>
            )}
          </View>
          <View>
            <AppText variant="title" accessibilityRole="header" testID="plan-title">
              {plan.title}
            </AppText>
            <AppText variant="detail">
              {categoryLabel(plan.category)} · {audienceLabel(plan, organizing)}
            </AppText>
          </View>
        </Photo>

        <MaxWidthContainer style={styles.body}>
          <View style={styles.facts}>
            <View style={styles.fact}>
              <AppText variant="caption" color={colors.textMuted}>
                Cuándo
              </AppText>
              <AppText variant="headline" testID="plan-start">
                {formatPlanStart(plan.startsAt, plan.startsTz)}
              </AppText>
              {isOtherTimeZone(plan.startsAt, plan.startsTz) && (
                <AppText variant="caption" color={colors.textMuted}>
                  Hora del lugar, no la de tu teléfono
                </AppText>
              )}
            </View>
            <View style={styles.fact}>
              <AppText variant="caption" color={colors.textMuted}>
                Dónde
              </AppText>
              <AppText variant="headline">{plan.place}</AppText>
            </View>
          </View>

          {published === '1' && state === 'organizing' && others === 0 && (
            <Notice
              icon="checkmark-circle-outline"
              tone="good"
              title="Tu plan ya está publicado"
              text="Te avisamos cuando alguien se sume."
            />
          )}
          <StateNotice state={state} plan={plan} canChat={inPlan && chatOpen} />
          {!!(problem ?? error) && (
            <Notice icon="alert-circle-outline" tone="bad" title={problem ?? error ?? ''} testID="plan-problem" />
          )}

          {!!plan.details && <AppText>{plan.details}</AppText>}

          {!inPlan && (
            <PersonRow person={plan.organizer} detail="Organiza" onPress={() => openProfile(plan.organizer)} />
          )}

          {state !== 'removed' && (
            <View style={styles.group}>
              <View style={styles.count}>
                <AppText variant="headline" accessibilityRole="header" testID="plan-count">
                  {attendeesLabel(plan)}
                </AppText>
                {state !== 'cancelled' && state !== 'past' && (
                  <AppText variant="detail" color={colors.textMuted}>
                    {placesLabel(plan)}
                  </AppText>
                )}
              </View>
              {plan.people.length > 0 && (
                <PlanPeople
                  people={plan.people}
                  organizerId={plan.organizer.id}
                  userId={user?.id}
                  friendIds={inPlan ? friendIds : []}
                  title={inPlan ? undefined : 'Tus amigos que van'}
                  // Siempre, no solo cuando falta alguien: si no, le confirmaría un bloqueo a quien fue bloqueado.
                  note={
                    inPlan && plan.attendeeCount > 1
                      ? 'Puede que no veas a todas las personas de la lista.'
                      : undefined
                  }
                  onOpen={openProfile}
                  onRemove={canRemove ? setRemoving : undefined}
                  disabled={busy}
                />
              )}
              {!inPlan && (
                <AppText variant="caption" color={colors.textMuted}>
                  La lista completa y el chat se abren cuando confirmas.
                </AppText>
              )}
            </View>
          )}

          <View style={styles.actions}>
            {(state === 'open' || state === 'full') && (
              <Button
                title={state === 'full' ? 'Ya se llenó' : 'Yo jalo'}
                size="large"
                disabled={state === 'full'}
                loading={joiningId === plan.id}
                onPress={() => {
                  setProblem(null);
                  void join(plan.id);
                }}
                testID="plan-join"
              />
            )}
            {inPlan && (
              <Button
                title={CHAT_LABELS[state] ?? 'Chat del plan'}
                size="large"
                variant={state === 'cancelled' || state === 'past' ? 'secondary' : 'primary'}
                onPress={() => router.push({ pathname: '/extra/planChat', params: { planId: plan.id } })}
                testID="plan-chat"
              />
            )}
            {state === 'going' && (
              <Button
                title="Salirme"
                size="large"
                variant="secondary"
                loading={busy}
                onPress={() => attempt(leave)}
                testID="plan-leave"
              />
            )}
            {state === 'organizing' && (
              <Button
                title="Cancelar plan"
                size="large"
                variant="secondary"
                loading={busy}
                onPress={() => setCancelling(true)}
                testID="plan-cancel"
              />
            )}
            {(state === 'removed' || state === 'cancelled' || state === 'full') && (
              <Button
                title="Ver otros planes"
                size="large"
                variant={state === 'full' ? 'secondary' : 'primary'}
                onPress={openPlans}
                testID="plan-others"
              />
            )}
          </View>
        </MaxWidthContainer>
      </ScrollView>

      <Sheet
        visible={cancelling}
        title="¿Cancelar este plan?"
        onClose={() => setCancelling(false)}
        testID="plan-confirm-cancel"
      >
        <AppText>
          {others === 0
            ? 'No se puede deshacer.'
            : `Le avisamos a ${others === 1 ? 'la persona que va' : `las ${others} personas que van`}. No se puede deshacer.`}
        </AppText>
        <Button
          title="Dejarlo como está"
          size="large"
          onPress={() => setCancelling(false)}
          testID="plan-keep"
        />
        <Button
          title="Sí, cancelar plan"
          size="large"
          variant="secondary"
          onPress={() => {
            setCancelling(false);
            void attempt(cancel);
          }}
          testID="plan-cancel-yes"
        />
      </Sheet>
      <Sheet
        visible={removing !== null}
        title={`¿Sacar a ${removing?.name ?? ''}?`}
        onClose={() => setRemoving(null)}
        testID="plan-confirm-remove"
      >
        <AppText>Ya no podrá ver el chat ni volver a este plan. No le mandamos aviso.</AppText>
        <Button title="Mejor no" size="large" onPress={() => setRemoving(null)} />
        <Button
          title="Sacar del plan"
          size="large"
          variant="secondary"
          onPress={() => {
            const person = removing;
            setRemoving(null);
            if (person) void attempt(() => remove(person.id));
          }}
          testID="plan-remove-yes"
        />
      </Sheet>
      <PlanJoinSheets safety={safety} blocked={blocked} />
    </View>
  );
}

export default whenPlansEnabled(PlanDetailScreen);

const CHAT_LABELS: Partial<Record<PlanState, string>> = { cancelled: 'Abrir el chat', past: 'Ver el chat' };

const audienceLabel = (plan: Plan, organizing: boolean): string => {
  if (plan.visibility === 'campus') return 'Lo ve tu campus';
  return organizing ? 'Lo ven tus amigos' : 'Solo para sus amigos';
};

function StateNotice({ state, plan, canChat }: { state: PlanState; plan: Plan; canChat: boolean }) {
  switch (state) {
    case 'going': {
      // El recordatorio llega una hora antes; a quien se suma después ya no le toca.
      const reminder = Date.parse(plan.startsAt) - Date.now() > HOUR_MS;
      return (
        <Notice
          icon="checkmark-circle-outline"
          tone="good"
          title="Ya vas"
          text={reminder ? 'Te avisamos una hora antes.' : undefined}
          testID="plan-state"
        />
      );
    }
    case 'full':
      return (
        <Notice
          icon="people-outline"
          title="Ya se llenó"
          text="Si alguien se sale, aquí podrás sumarte."
          testID="plan-state"
        />
      );
    case 'removed':
      return (
        <Notice
          icon="close-circle-outline"
          title="Ya no puedes sumarte a este plan"
          text="Hay más planes a los que puedes ir."
          testID="plan-state"
        />
      );
    case 'cancelled':
      return (
        <Notice
          icon="close-circle-outline"
          tone="bad"
          title="Este plan se canceló"
          text={canChat ? 'Pueden seguir platicando en el chat del plan.' : undefined}
          testID="plan-state"
        />
      );
    case 'past':
      return <Notice icon="time-outline" title="Este plan ya pasó" testID="plan-state" />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  bar: { paddingHorizontal: spacing.xl },
  hero: { minHeight: 260, justifyContent: 'space-between', gap: 96, padding: spacing.xl },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  moderation: { paddingHorizontal: spacing.md },
  body: { gap: spacing.xl, padding: spacing.xl },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  fact: { flexGrow: 1, flexBasis: 140, gap: spacing.xs },
  group: { gap: spacing.md },
  count: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  actions: { gap: spacing.md },
});
