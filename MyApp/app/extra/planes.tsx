import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import PlanCard from '../../components/plans/PlanCard';
import PlanJoinSheets from '../../components/plans/PlanJoinSheets';
import { whenPlansEnabled } from '../../components/plans/whenPlansEnabled';
import Notice from '../../components/raites/Notice';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import FilterPill from '../../components/ui/FilterPill';
import Segmented from '../../components/ui/Segmented';
import Sheet from '../../components/ui/Sheet';
import Skeleton, { SkeletonGroup } from '../../components/ui/Skeleton';
import { useUser } from '../../context/UserContext';
import { usePlanJoin } from '../../hooks/usePlanJoin';
import { usePlans } from '../../hooks/usePlans';
import { logError } from '../../services/monitoring';
import type { Plan, PlanCategory } from '../../services/planService';
import { colors, radius, shadows, spacing } from '../../theme';
import { activeOwnPlans, filterPlans, MAX_ACTIVE_PLANS, PLAN_CATEGORIES, splitMyPlans } from '../../utils/planDetails';
import { isExpectedPlanError, planErrorMessage } from '../../utils/planMessages';

type Tab = 'upcoming' | 'mine';

const TABS = [
  { value: 'upcoming', label: 'Por venir', testID: 'planes-tab-upcoming' },
  { value: 'mine', label: 'Mis planes', testID: 'planes-tab-mine' },
] as const;

function PlanesScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { user, userProfile, loading: loadingUser } = useUser();
  const isGuest = !!user?.is_anonymous;
  const campusId = userProfile?.campusId ?? null;
  const { upcoming, mine, loading, refreshing, error, load, reload, refresh } = usePlans(
    isGuest ? null : user?.id,
    campusId,
  );
  const [tab, setTab] = useState<Tab>('upcoming');
  const [today, setToday] = useState(false);
  const [category, setCategory] = useState<PlanCategory | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openPlan = useCallback(
    (planId: string) => router.push({ pathname: '/extra/planDetail', params: { planId } }),
    [router],
  );

  const onJoined = useCallback(
    async (planId: string, failure: unknown) => {
      if (!failure) {
        openPlan(planId);
        return;
      }
      if (!isExpectedPlanError(failure)) logError('Error al confirmar en un plan', failure);
      setProblem(planErrorMessage(failure));
      await load();
    },
    [load, openPlan],
  );
  const { join, joiningId, safety, blocked } = usePlanJoin(user?.id, onJoined);

  const sections = useMemo((): { title?: string; data: Plan[] }[] => {
    if (tab === 'upcoming') {
      const found = filterPlans(upcoming, { today, category });
      return found.length ? [{ data: found }] : [];
    }
    const split = splitMyPlans(mine);
    return [
      { title: 'Por venir', data: split.upcoming },
      { title: 'Ya pasaron', data: split.past },
    ].filter((section) => section.data.length > 0);
  }, [tab, upcoming, mine, today, category]);

  if (isGuest) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState icon="calendar-outline" message="Crea una cuenta para usar Planes." testID="planes-guest" />
      </View>
    );
  }

  const publish = () => {
    if (activeOwnPlans(mine, user?.id) >= MAX_ACTIVE_PLANS) setLimitReached(true);
    else router.push('/extra/publishPlan');
  };

  const renderBody = () => {
    // La sesión se renueva sola y vuelve a marcar carga: solo cuenta mientras no hay perfil.
    if (loading || (loadingUser && !userProfile)) {
      return (
        <SkeletonGroup label="Cargando planes" testID="planes-loading" style={styles.loading}>
          <Skeleton height={52} rounded="full" />
          <Skeleton height={290} rounded="card" />
          <Skeleton height={290} rounded="card" />
        </SkeletonGroup>
      );
    }
    if (error && upcoming.length === 0 && mine.length === 0) {
      return (
        <View style={styles.fill} testID="planes-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }

    const filtering = today || category !== null;
    return (
      <>
        <SectionList
          sections={sections}
          keyExtractor={(plan) => plan.id}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          contentContainerStyle={[styles.list, { paddingBottom: bottom + 104 }]}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={
            <View style={styles.header}>
              <Segmented options={TABS} value={tab} onChange={setTab} />
              {tab === 'upcoming' && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  style={styles.filterBar}
                >
                  <FilterPill
                    label="Hoy"
                    selected={today}
                    onPress={() => setToday((value) => !value)}
                    testID="planes-today"
                  />
                  {PLAN_CATEGORIES.map((option) => (
                    <FilterPill
                      key={option.value}
                      label={option.label}
                      selected={category === option.value}
                      onPress={() => setCategory((value) => (value === option.value ? null : option.value))}
                      testID={`planes-category-${option.value}`}
                    />
                  ))}
                </ScrollView>
              )}
              {!!error && (
                <Notice icon="alert-circle-outline" tone="bad" title={error} testID="planes-refresh-error" />
              )}
              {tab === 'upcoming' && !!userProfile && !campusId && (
                <View style={styles.paper} testID="planes-no-campus">
                  <AppText variant="headline" color={colors.onLight}>
                    Por ahora solo ves planes de tus amigos
                  </AppText>
                  <AppText color={colors.paperMuted}>Elige tu campus para ver lo que se arma ahí.</AppText>
                  <Button
                    title="Elegir campus"
                    variant="dark"
                    onPress={() => router.push('/extra/completeProfile')}
                    style={styles.paperButton}
                    testID="planes-choose-campus"
                  />
                </View>
              )}
            </View>
          }
          renderSectionHeader={({ section }) =>
            section.title ? (
              <AppText variant="headline" accessibilityRole="header" style={styles.sectionTitle}>
                {section.title}
              </AppText>
            ) : null
          }
          renderItem={({ item }) => (
            <PlanCard
              plan={item}
              userId={user?.id}
              joining={joiningId === item.id}
              onOpen={() => openPlan(item.id)}
              onJoin={() => void join(item.id)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="calendar-outline"
              testID="planes-empty"
              message={
                tab === 'mine'
                  ? 'Todavía no vas a ningún plan.'
                  : filtering
                    ? 'No hay planes con ese filtro. ¿Armas uno?'
                    : 'Nadie ha armado plan. ¿Empiezas tú?'
              }
            />
          }
        />
        <Button
          title="Armar plan"
          icon="add"
          variant="light"
          testID="planes-publish"
          onPress={publish}
          style={[styles.publish, { bottom: bottom + spacing.xl }]}
        />
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
      <PlanJoinSheets safety={safety} blocked={blocked} />
      <Sheet
        visible={problem !== null}
        title="No quedaste en el plan"
        onClose={() => setProblem(null)}
        testID="planes-problem"
      >
        <AppText>{problem}</AppText>
        <Button title="Entendido" size="large" onPress={() => setProblem(null)} />
      </Sheet>
      <Sheet
        visible={limitReached}
        title="Ya tienes 3 planes activos"
        onClose={() => setLimitReached(false)}
        testID="planes-limit"
      >
        <AppText>Para armar otro, espera a que pase uno o cancela alguno.</AppText>
        <Button
          title="Ver mis planes"
          size="large"
          onPress={() => {
            setLimitReached(false);
            setTab('mine');
          }}
          testID="planes-limit-mine"
        />
        <Button title="Cerrar" size="large" variant="secondary" onPress={() => setLimitReached(false)} />
      </Sheet>
    </View>
  );
}

export default whenPlansEnabled(PlanesScreen);

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  loading: { gap: spacing.lg, padding: spacing.lg },
  list: { padding: spacing.lg },
  header: { gap: spacing.md, paddingBottom: spacing.lg },
  // Las píldoras llegan hasta la orilla de la pantalla al deslizar.
  filterBar: { marginHorizontal: -spacing.lg },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  paper: { gap: spacing.sm, padding: spacing.xl, borderRadius: radius.card, backgroundColor: colors.paper },
  paperButton: { alignSelf: 'flex-start', marginTop: spacing.sm },
  sectionTitle: { paddingVertical: spacing.md },
  separator: { height: spacing.lg },
  publish: { position: 'absolute', alignSelf: 'center', minHeight: 52, boxShadow: shadows.floating },
});
