import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
import type { RequestStatus } from '../../hooks/useSuggestions';

interface Props {
  name: string;
  status?: RequestStatus;
  onPress: () => void;
  testID?: string;
}

export default function AddFriendButton({ name, status, onPress, testID }: Props) {
  const sent = status === 'sent';

  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={sent ? `Solicitud enviada a ${name}` : `Agregar a ${name}`}
      accessibilityState={{ disabled: !!status, busy: status === 'sending' }}
      style={[styles.button, sent && styles.sent]}
      onPress={onPress}
      disabled={!!status}
    >
      {status === 'sending' ? (
        <ActivityIndicator size="small" color="#121212" />
      ) : (
        <Text style={[styles.text, sent && styles.sentText]}>{sent ? 'Enviada' : 'Agregar'}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#bb86fc',
    borderWidth: 1,
    borderColor: '#bb86fc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sent: { backgroundColor: 'transparent', borderColor: '#555' },
  text: { color: '#121212', fontSize: 15, fontWeight: '700' },
  sentText: { color: '#ddd' },
});
