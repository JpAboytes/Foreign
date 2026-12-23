import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Avatar from '../common/Avatar';
import AddFriendButton from './AddFriendButton';
import type { RequestStatus } from '../../hooks/useSuggestions';
import { Suggestion, suggestionReasons } from '../../services/suggestionService';

interface Props {
  suggestion: Suggestion;
  status?: RequestStatus;
  onPress: () => void;
  onAdd: () => void;
}

/** Fila de la lista completa, con todos los motivos. */
export default function SuggestionRow({ suggestion, status, onPress, onAdd }: Props) {
  const reasons = suggestionReasons(suggestion);

  return (
    <View style={styles.card} testID={`suggestion-${suggestion.id}`}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Ver el perfil de ${suggestion.name}. ${reasons.join(', ')}`}
          style={styles.person}
          onPress={onPress}
        >
          <Avatar name={suggestion.name} photo={suggestion.photo} size={52} />
          <View style={styles.text}>
            <Text style={styles.name} numberOfLines={1}>{suggestion.name}</Text>
            {!!suggestion.university && (
              <Text style={styles.university} numberOfLines={1}>{suggestion.university}</Text>
            )}
          </View>
        </TouchableOpacity>
        <AddFriendButton
          testID={`suggestion-add-${suggestion.id}`}
          name={suggestion.name}
          status={status}
          onPress={onAdd}
        />
      </View>
      <View style={styles.reasons}>
        {reasons.map((reason) => (
          <Text key={reason} style={styles.reason}>{reason}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1e1e1e', borderRadius: 14, padding: 14, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center' },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 52, marginRight: 10 },
  text: { flex: 1, marginLeft: 12 },
  name: { color: '#fff', fontSize: 16, fontWeight: '700' },
  university: { color: '#aaa', fontSize: 14, marginTop: 2 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  reason: {
    color: '#ddd',
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#2a2a2a',
  },
});
