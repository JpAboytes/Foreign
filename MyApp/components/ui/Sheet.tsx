import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';

type Props = {
  visible: boolean;
  title: string;
  /** Tocar fuera o el botón atrás de Android. */
  onClose: () => void;
  children: React.ReactNode;
  testID?: string;
};

/** Hoja que sube desde abajo para confirmar algo o elegir de una lista. */
export default function Sheet({ visible, title, onClose, children, testID }: Props) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.sheet} testID={testID} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          <ScrollView bounces={false} contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}>
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: colors.scrim },
  sheet: {
    width: '100%',
    maxWidth: 800,
    maxHeight: '90%',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
  },
  content: { gap: spacing.lg, padding: spacing.xl },
});
