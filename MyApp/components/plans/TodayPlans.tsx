import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePlanCards } from '../../hooks/usePlanCards';
import type { Plan } from '../../services/planService';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import TextLink from '../ui/TextLink';
import PlanCard from './PlanCard';
import PlanJoinSheets from './PlanJoinSheets';

const MAX_CARDS = 5;

type Props = {
  /** Los de hoy, por hora. */
  plans: Plan[];
  userId: string | null | undefined;
  reload: () => Promise<void>;
};

/** Parada de Inicio: hasta 5 planes de hoy, o una línea para armar uno. */
export default function TodayPlans({ plans, userId, reload }: Props) {
  const router = useRouter();
  const { open, join, joiningId, sheets } = usePlanCards(userId, reload);

  const cards = plans.slice(0, MAX_CARDS).map((plan) => (
    <View key={plan.id} style={plans.length > 1 && styles.card}>
      <PlanCard
        plan={plan}
        userId={userId}
        joining={joiningId === plan.id}
        onOpen={() => open(plan.id)}
        onJoin={() => void join(plan.id)}
      />
    </View>
  ));

  return (
    <View testID="home-plans">
      {plans.length === 0 ? (
        <View style={styles.invite}>
          <AppText style={styles.question}>¿Armas uno?</AppText>
          <Button title="Armar plan" onPress={() => router.push('/extra/publishPlan')} testID="home-plans-publish" />
        </View>
      ) : (
        <>
          {plans.length === 1 ? (
            cards
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.strip}
              contentContainerStyle={styles.cards}
            >
              {cards}
            </ScrollView>
          )}
          <TextLink
            title="Ver todos"
            accessibilityLabel="Ver todos los planes"
            onPress={() => router.push('/extra/planes')}
            testID="home-plans-all"
          />
        </>
      )}
      {/* También sin planes: el aviso de que no quedó debe seguir aunque ese plan ya no esté en la lista. */}
      <PlanJoinSheets {...sheets} />
    </View>
  );
}

const CARD_WIDTH = 288;

const styles = StyleSheet.create({
  // Las tarjetas llegan hasta la orilla de la pantalla al deslizar.
  strip: { marginRight: -spacing.lg },
  cards: { gap: spacing.md, paddingRight: spacing.lg },
  card: { width: CARD_WIDTH },
  invite: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  question: { flexShrink: 1 },
});
