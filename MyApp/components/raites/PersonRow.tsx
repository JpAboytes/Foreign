import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import type { RaitePerson } from '../../services/raiteTripService';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';

type Props = {
  person: RaitePerson;
  detail: string;
  onPress: () => void;
  /** Botones junto a la persona. */
  action?: React.ReactNode;
  /** Botones debajo de la persona. */
  children?: React.ReactNode;
};

/** Conductor o pasajero; tocar su nombre abre el perfil. */
export default function PersonRow({ person, detail, onPress, action, children }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${person.name}. ${detail}. Ver perfil`}
          onPress={onPress}
          style={({ pressed }) => [styles.person, pressed && styles.pressed]}
        >
          <Avatar name={person.name} photo={person.photo} size={48} />
          <View style={styles.names}>
            <AppText variant="label">{person.name}</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {detail}
            </AppText>
          </View>
        </Pressable>
        {action}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  names: { flex: 1, gap: spacing.xs },
  pressed: { opacity: 0.75 },
});
