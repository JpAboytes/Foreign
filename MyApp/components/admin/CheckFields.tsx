import React from 'react';
import { StyleSheet } from 'react-native';
import { colors } from '../../theme';
import AppText from '../ui/AppText';

/** Junto al botón final: el campo con error puede haber quedado fuera de la vista. */
export default function CheckFields() {
  return (
    <AppText variant="detail" color={colors.pink} style={styles.text}>
      Revisa los campos marcados en rosa.
    </AppText>
  );
}

const styles = StyleSheet.create({
  text: { textAlign: 'center' },
});
