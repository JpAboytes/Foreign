import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Avatar from '../common/Avatar';
import AddFriendButton from './AddFriendButton';
import type { RequestStatus } from '../../hooks/useSuggestions';
import { Suggestion, suggestionSummary } from '../../services/suggestionService';

interface Props {
  suggestion: Suggestion;
  status?: RequestStatus;
  onPress: () => void;
  onAdd: () => void;
}

/** Tarjeta del carrusel del feed. */
export default function SuggestionCard({ suggestion, status, onPress, onAdd }: Props) {
  const summary = suggestionSummary(suggestion);

  return (
    <View style={styles.card} testID={`suggestion-${suggestion.id}`}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Ver el perfil de ${suggestion.name}. ${summary}`}
        style={styles.person}
        onPress={onPress}
      >
        <Avatar name={suggestion.name} photo={suggestion.photo} size={64} />
        <Text style={styles.name} numberOfLines={1}>{suggestion.name}</Text>
        <Text style={styles.reason} numberOfLines={3}>{summary}</Text>
      </TouchableOpacity>
      <AddFriendButton
        testID={`suggestion-add-${suggestion.id}`}
        name={suggestion.name}
        status={status}
        onPress={onAdd}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 158, backgroundColor: '#1e1e1e', borderRadius: 14, padding: 12, paddingTop: 16 },
  person: { flex: 1, alignItems: 'center', marginBottom: 10 },
  name: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 8 },
  reason: { color: '#ccc', fontSize: 13, lineHeight: 18, minHeight: 54, textAlign: 'center', marginTop: 4 },
});
