import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { colors } from '../../theme';
import EmptyState from '../common/EmptyState';

export default function MapWebFallback() {
  return (
    <View style={styles.screen}>
      <EmptyState
        icon="phone-portrait-outline"
        message="El mapa solo está en la app del teléfono."
        action={{ label: 'Descargar la app', onPress: () => Linking.openURL('https://play.google.com/store') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});
