import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

function Notice({ icon, title, message, action, testID }: Props) {
  return (
    <View style={styles.card} testID={testID}>
      <Ionicons name={icon} size={32} color="#bb86fc" />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {action && (
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={action.onPress}>
          <Text style={styles.buttonText}>{action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export const SuggestionsError = ({ onRetry }: { onRetry: () => void }) => (
  <Notice
    testID="suggestions-error"
    icon="cloud-offline-outline"
    title="No pudimos cargar las sugerencias."
    message="Revisa tu conexión e inténtalo de nuevo."
    action={{ label: 'Reintentar', onPress: onRetry }}
  />
);

export const SuggestionsEmpty = ({
  profileIncomplete,
  onCompleteProfile,
}: {
  profileIncomplete: boolean;
  onCompleteProfile: () => void;
}) => (
  <Notice
    testID="suggestions-empty"
    icon="people-outline"
    title="Aún no encontramos gente como tú"
    message={
      profileIncomplete
        ? 'Agrega tu campus, tu estado y lo que te gusta para verla aquí.'
        : 'Cuando se una alguien de tu campus, de tu estado o con tus gustos, lo verás aquí.'
    }
    action={profileIncomplete ? { label: 'Completar mi perfil', onPress: onCompleteProfile } : undefined}
  />
);

const styles = StyleSheet.create({
  card: { backgroundColor: '#1e1e1e', borderRadius: 14, padding: 20, alignItems: 'center' },
  title: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center', marginTop: 10 },
  message: { color: '#bbb', fontSize: 14, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  button: {
    minHeight: 48,
    alignSelf: 'stretch',
    marginTop: 16,
    borderRadius: 10,
    backgroundColor: '#bb86fc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#121212', fontSize: 16, fontWeight: '700' },
});
