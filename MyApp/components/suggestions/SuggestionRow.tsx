import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { RequestStatus } from '../../hooks/useSuggestions';
import { Suggestion, suggestionReasons, suggestionSummary } from '../../services/suggestionService';
import { spacing, touchTarget } from '../../theme';
import Card from '../ui/Card';
import Person from '../ui/Person';
import AddFriendButton from './AddFriendButton';

interface Props {
  suggestion: Suggestion;
  status?: RequestStatus;
  /** Todos los motivos en lugar del principal. */
  allReasons?: boolean;
  onPress: () => void;
  onAdd: () => void;
}

/** Persona sugerida, con lo que tienen en común y el botón para agregarla. */
export default function SuggestionRow({ suggestion, status, allReasons = false, onPress, onAdd }: Props) {
  const reasons = allReasons ? suggestionReasons(suggestion).join(' · ') : suggestionSummary(suggestion);

  return (
    <Card style={styles.card} testID={`suggestion-${suggestion.id}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver el perfil de ${suggestion.name}. ${reasons}`}
        style={({ pressed }) => [styles.person, pressed && styles.pressed]}
        onPress={onPress}
      >
        <Person name={suggestion.name} photo={suggestion.photo} detail={reasons} detailLines={allReasons ? 4 : 3} size={48} />
      </Pressable>
      <AddFriendButton
        testID={`suggestion-add-${suggestion.id}`}
        name={suggestion.name}
        status={status}
        onPress={onAdd}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  // Si el nombre y el botón no caben juntos, el botón baja.
  card: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  person: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minHeight: touchTarget, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
