import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Mentor } from '../../services/mentorService';
import { colors, radius, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';
import Card from '../ui/Card';
import Person from '../ui/Person';

interface MentorCardProps {
  mentor: Mentor;
  onPress: (mentor: Mentor) => void;
}

const VISIBLE_TOPICS = 3;

const topicsText = (topics: string[]): string => {
  const hidden = topics.length - VISIBLE_TOPICS;
  return topics.slice(0, VISIBLE_TOPICS).join(', ') + (hidden > 0 ? ` y ${hidden} más` : '');
};

export default function MentorCard({ mentor, onPress }: MentorCardProps) {
  return (
    <Pressable accessibilityRole="button" onPress={() => onPress(mentor)}>
      {({ pressed }) => (
        <Card style={[styles.card, pressed && styles.pressed]}>
          <View style={styles.row}>
            <Person name={mentor.name} photo={mentor.photo} detail={mentor.university} size={56} style={styles.person} />
            {mentor.rating ? (
              <View style={styles.rating} accessibilityLabel={`Calificación ${mentor.rating}`}>
                <Ionicons name="star" size={16} color={colors.primary} />
                <AppText variant="label">{mentor.rating}</AppText>
              </View>
            ) : (
              <AppText variant="label">Nuevo</AppText>
            )}
          </View>

          {!!mentor.topics?.length && <AppText variant="detail">{topicsText(mentor.topics)}</AppText>}

          <View style={styles.row}>
            <AppText
              variant="detail"
              color={mentor.isAvailable ? colors.primary : colors.textMuted}
              style={styles.person}
            >
              {mentor.isAvailable ? 'Disponible ahora' : 'No disponible'}
            </AppText>
            {/* Toda la tarjeta se toca: esta píldora solo dice qué pasa al hacerlo. */}
            <View style={styles.pill}>
              <AppText variant="label" color={colors.onLight}>
                Ver mentor
              </AppText>
            </View>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  person: { flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  pill: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});
