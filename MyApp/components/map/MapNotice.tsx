import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface Props {
  title?: string;
  message: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

/** Aviso sobre el mapa. */
export default function MapNotice({ title, message, action, testID }: Props) {
  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.text}>
        {!!title && <Text style={styles.title}>{title}</Text>}
        <Text style={styles.message}>{message}</Text>
      </View>
      {action && (
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={action.onPress}>
          <Text style={styles.buttonText}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#1e1e1e',
    borderWidth: 1,
    borderColor: '#333',
  },
  text: { flex: 1 },
  title: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 4 },
  message: { color: '#ccc', fontSize: 14, lineHeight: 19 },
  button: { minHeight: 44, justifyContent: 'center', paddingLeft: 14 },
  buttonText: { color: '#bb86fc', fontSize: 15, fontWeight: '700' },
});
