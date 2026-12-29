import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import PlanForm from '../../components/plans/PlanForm';
import { PlanSafetySheet } from '../../components/plans/PlanJoinSheets';
import { whenPlansEnabled } from '../../components/plans/whenPlansEnabled';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import { useUser } from '../../context/UserContext';
import { usePlanCampus } from '../../hooks/usePlanCampus';
import { usePlanDetail } from '../../hooks/usePlanDetail';
import { PLAN_TIPS } from '../../hooks/usePlanJoin';
import { useRaiteSafety } from '../../hooks/useRaiteSafety';
import { findPublishedPlan, publishPlan, updatePlan, type PlanInput } from '../../services/planService';
import { PhotoUploadError } from '../../services/privatePhotoService';
import { colors } from '../../theme';
import { planState } from '../../utils/planDetails';
import { isExpectedPlanError } from '../../utils/planMessages';

/** Armar un plan o, con `planId`, editar uno propio que aún no empieza. */
function PublishPlanScreen() {
  const router = useRouter();
  const { planId } = useLocalSearchParams<{ planId?: string }>();
  const { user, userProfile, loading: loadingUser } = useUser();
  const { plan, loading, error, load, reload } = usePlanDetail(planId, user?.id);
  const { guard, sheet } = useRaiteSafety(user?.id, PLAN_TIPS);
  // Lo que se mandó sin saber si llegó: antes de mandarlo igual otra vez se busca, para no publicar el plan dos veces.
  const unconfirmed = useRef(new Set<string>());

  const publish = async (input: PlanInput) => {
    const userId = user?.id ?? '';
    const sent = JSON.stringify(input);
    const saved = unconfirmed.current.has(sent) ? await findPublishedPlan(userId, input) : null;
    if (saved) return saved;
    try {
      return await publishPlan(userId, input);
    } catch (e) {
      if (!isExpectedPlanError(e) && !(e instanceof PhotoUploadError)) unconfirmed.current.add(sent);
      throw e;
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  // Al renovarse la sesión vuelve a marcarse como cargando: quitar el formulario borraría lo escrito.
  const waitingUser = loadingUser && !user;
  const hasCampus = !!userProfile?.campusId;
  const { campus, ready: campusReady, failed: campusFailed, retry: retryCampus } = usePlanCampus(
    planId ? undefined : userProfile?.campusId,
  );
  // Se espera al perfil y al campus para abrir con la hora correcta; ya abierto, el formulario no se quita.
  const [opened, setOpened] = useState(false);
  const canOpen = !planId && !loadingUser && campusReady;
  useEffect(() => {
    if (canOpen) setOpened(true);
  }, [canOpen]);

  if (!planId && (canOpen || opened)) {
    return (
      <View style={styles.screen}>
        <PlanForm
          // Si el perfil llegó con el formulario ya abierto, «Mi campus» sale hasta conocer su hora.
          hasCampus={hasCampus && campusReady}
          campus={campus}
          guard={guard}
          onSave={publish}
          onSaved={(id) =>
            router.replace({ pathname: '/extra/planDetail', params: { planId: id, published: '1' } })
          }
        />
        <PlanSafetySheet {...sheet} />
      </View>
    );
  }
  if (!planId && campusFailed) {
    return (
      <View style={styles.screen}>
        <ErrorState message="No pudimos cargar tu campus. Revisa tu conexión." onRetry={retryCampus} />
      </View>
    );
  }
  if (!planId || loading || waitingUser) {
    return (
      <View style={styles.screen}>
        <CardListSkeleton label="Cargando el plan" height={96} rounded="photo" testID="plan-form-loading" />
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.screen}>
        <ErrorState message={error} onRetry={reload} />
      </View>
    );
  }
  if (!plan || planState(plan, user?.id) !== 'organizing') {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState
          icon="calendar-outline"
          message="Este plan ya no se puede editar."
          action={{ label: 'Ver planes', onPress: () => router.dismissTo('/extra/planes') }}
          testID="plan-form-unavailable"
        />
      </View>
    );
  }
  const save = async (input: PlanInput) => {
    await updatePlan(plan.organizer.id, plan, input);
    return plan.id;
  };
  return (
    <View style={styles.screen}>
      <PlanForm
        plan={plan}
        hasCampus={hasCampus}
        onSave={save}
        onSaved={(id) => router.dismissTo({ pathname: '/extra/planDetail', params: { planId: id } })}
      />
    </View>
  );
}

export default whenPlansEnabled(PublishPlanScreen);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { alignItems: 'center', justifyContent: 'center' },
});
