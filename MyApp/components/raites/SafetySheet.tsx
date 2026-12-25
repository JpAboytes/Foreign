import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { colors, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Sheet from '../ui/Sheet';
import TextLink from '../ui/TextLink';

const TIPS: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }[] = [
  { icon: 'person-outline', text: 'Revisa el perfil y platiquen antes de salir.' },
  { icon: 'share-outline', text: 'Comparte los datos del viaje con alguien de confianza.' },
  { icon: 'people-outline', text: 'Reúnanse en un lugar público y con gente.' },
  { icon: 'alert-circle-outline', text: 'Está prohibido cobrar para ganar dinero con un raite.' },
];

type Props = {
  visible: boolean;
  /** Falta declarar 18 años o más. */
  needsAdult: boolean;
  saving: boolean;
  error: string | null;
  onAccept: () => void;
  onClose: () => void;
};

/** «Antes de viajar»: consejos y declaración de mayoría de edad. */
export default function SafetySheet({ visible, needsAdult, saving, error, onAccept, onClose }: Props) {
  const [checked, setChecked] = useState(false);
  useAnnouncement(error);

  useEffect(() => {
    if (visible) setChecked(false);
  }, [visible]);

  return (
    <Sheet visible={visible} title="Antes de viajar" onClose={onClose} testID="raite-safety">
      <AppText>Foreign verifica el correo de la universidad, no a la persona, su licencia ni su coche.</AppText>
      {TIPS.map((tip) => (
        <View key={tip.icon} style={styles.tip}>
          <Ionicons name={tip.icon} size={22} color={colors.primary} />
          <AppText style={styles.text}>{tip.text}</AppText>
        </View>
      ))}
      {needsAdult && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="Tengo 18 años o más"
          accessibilityState={{ checked }}
          testID="raite-adult-checkbox"
          onPress={() => setChecked((value) => !value)}
          style={styles.checkbox}
        >
          <Ionicons
            name={checked ? 'checkbox' : 'square-outline'}
            size={26}
            color={checked ? colors.primary : colors.text}
          />
          <AppText variant="label" style={styles.text}>
            Tengo 18 años o más
          </AppText>
        </Pressable>
      )}
      {!!error && (
        <AppText variant="caption" color={colors.pink} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
      <Button
        title="Entendido, continuar"
        size="large"
        testID="raite-safety-continue"
        disabled={needsAdult && !checked}
        loading={saving}
        onPress={onAccept}
      />
      <TextLink title="Ahora no" onPress={onClose} testID="raite-safety-close" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tip: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1 },
  checkbox: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
