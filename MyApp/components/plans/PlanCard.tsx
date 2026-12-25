import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import type { Plan } from '../../services/planService';
import { formatPlanStart } from '../../utils/planDates';
import { attendeesLabel, planState, planTag } from '../../utils/planDetails';
import Avatar from '../common/Avatar';
import { GlassLabel } from '../raites/RaiteScene';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Card, { Perforation } from '../ui/Card';
import Photo from '../ui/Photo';
import { PLAN_SCENES } from './planScenes';

const MAX_FACES = 3;

type Props = {
  plan: Plan;
  userId: string | null | undefined;
  /** «Yo jalo» en curso. */
  joining?: boolean;
  onOpen: () => void;
  onJoin: () => void;
};

/** Boleto de un plan: arriba se lee y abre el detalle; abajo, quiénes van y el botón. */
export default function PlanCard({ plan, userId, joining = false, onOpen, onJoin }: Props) {
  const start = formatPlanStart(plan.startsAt, plan.startsTz);
  const tag = planTag(plan, userId);
  const organizer = plan.organizer.id === userId ? 'Lo armaste tú' : `Organiza ${plan.organizer.name}`;
  const faces = plan.people.slice(0, MAX_FACES);
  return (
    <Card testID={`plan-${plan.id}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${plan.title}, ${start}, en ${plan.place}. ${organizer}. ${tag}`}
        accessibilityHint="Abre el plan"
        testID={`plan-open-${plan.id}`}
        onPress={onOpen}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Photo source={PLAN_SCENES[plan.category]} rounded="none" style={styles.scene}>
          <GlassLabel text={start} />
          <GlassLabel text={tag} />
        </Photo>
        <View style={styles.texts}>
          <AppText variant="headline">{plan.title}</AppText>
          <AppText variant="detail" color={colors.textMuted}>
            {plan.place}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {organizer}
          </AppText>
        </View>
      </Pressable>
      <Perforation />
      <View style={styles.footer}>
        <View style={styles.people}>
          {faces.length > 0 && (
            <View style={styles.faces}>
              {faces.map((person, i) => (
                <View key={person.id} style={[styles.face, i > 0 && styles.overlap]}>
                  <Avatar name={person.name} photo={person.photo} size={32} />
                </View>
              ))}
            </View>
          )}
          <AppText variant="label">{attendeesLabel(plan)}</AppText>
        </View>
        {planState(plan, userId) === 'open' ? (
          <Button
            title="Yo jalo"
            accessibilityLabel={`Yo jalo: ${plan.title}`}
            loading={joining}
            onPress={onJoin}
            testID={`plan-join-${plan.id}`}
          />
        ) : (
          <Button
            title="Ver plan"
            variant="secondary"
            accessibilityLabel={`Ver plan: ${plan.title}`}
            onPress={onOpen}
          />
        )}
      </View>
    </Card>
  );
}

const FACE_BORDER = 2;

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  scene: {
    minHeight: 136,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.md,
  },
  texts: { gap: spacing.xs, paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  people: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  faces: { flexDirection: 'row' },
  face: { borderWidth: FACE_BORDER, borderColor: colors.surface, borderRadius: radius.full },
  overlap: { marginLeft: -spacing.md },
});
