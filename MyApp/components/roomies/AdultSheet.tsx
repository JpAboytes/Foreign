import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Sheet from '../ui/Sheet';
import InfoRow from './InfoRow';

export type AdultSheetProps = {
  visible: boolean;
  saving: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

/** Se muestra una sola vez, antes de publicar o de escribirle a alguien. */
export default function AdultSheet({ visible, saving, error, onConfirm, onClose }: AdultSheetProps) {
  const [checked, setChecked] = useState(false);
  return (
    <Sheet visible={visible} title="Antes de empezar" onClose={onClose} testID="adult-sheet">
      <AppText color={colors.textMuted}>Lo confirmas una sola vez, antes de publicar o escribirle a alguien.</AppText>
      <InfoRow icon="home-outline" title="Solo la zona" text="No pongas calle, número ni teléfono en tu anuncio." />
      <InfoRow
        icon="shield-checkmark-outline"
        title="Foreign no verifica anuncios"
        text="Tampoco cobra ni guarda depósitos."
      />
      <InfoRow icon="flag-outline" title="Reporta lo raro" text="Un admin lo revisa." />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        testID="adult-check"
        onPress={() => setChecked((value) => !value)}
        style={styles.check}
      >
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={24} color={colors.primary} />
        <AppText style={styles.checkText}>Confirmo que tengo 18 años o más</AppText>
      </Pressable>
      {!!error && (
        <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
      <Button
        title="Continuar"
        size="large"
        disabled={!checked}
        loading={saving}
        onPress={onConfirm}
        testID="adult-confirm"
      />
      <Button title="Ahora no" size="large" variant="secondary" onPress={onClose} testID="adult-cancel" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  checkText: { flex: 1 },
});
