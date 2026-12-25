import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing, touchTarget } from '../../theme';
import type { PlanPerson } from '../../services/planService';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Person from '../ui/Person';

type Props = {
  people: PlanPerson[];
  organizerId: string;
  userId: string | null | undefined;
  friendIds: string[];
  /** Arriba de la lista. */
  title?: string;
  /** Debajo de la lista. */
  note?: string;
  onOpen: (person: PlanPerson) => void;
  /** Solo quien organiza: agrega «Sacar» a los demás. */
  onRemove?: (person: PlanPerson) => void;
  disabled?: boolean;
};

/** Quiénes van; tocar a alguien abre su perfil, donde también se puede reportar o bloquear. */
export default function PlanPeople({
  people, organizerId, userId, friendIds, title, note, onOpen, onRemove, disabled = false,
}: Props) {
  return (
    <View style={styles.card} testID="plan-people">
      {!!title && (
        <AppText variant="caption" color={colors.textMuted}>
          {title}
        </AppText>
      )}
      {people.map((person) => {
        const me = person.id === userId;
        const name = me ? 'Tú' : person.name;
        const detail =
          person.id === organizerId
            ? me ? 'Organizas' : 'Organiza'
            : friendIds.includes(person.id) ? 'De tus amigos' : undefined;
        const row = <Person name={name} photo={person.photo} detail={detail} />;
        return (
          <View key={person.id} style={styles.row}>
            {me ? (
              <View accessible style={styles.person}>
                {row}
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}${detail ? `. ${detail}` : ''}. Ver perfil`}
                onPress={() => onOpen(person)}
                style={({ pressed }) => [styles.person, pressed && styles.pressed]}
              >
                {row}
              </Pressable>
            )}
            {onRemove && !me && (
              <Button
                title="Sacar"
                variant="secondary"
                accessibilityLabel={`Sacar a ${person.name}`}
                disabled={disabled}
                onPress={() => onRemove(person)}
                testID={`plan-remove-${person.id}`}
              />
            )}
          </View>
        );
      })}
      {!!note && (
        <AppText variant="caption" color={colors.textMuted}>
          {note}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  person: { flex: 1, minHeight: touchTarget, justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
