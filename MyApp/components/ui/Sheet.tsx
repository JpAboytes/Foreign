import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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

/** Lo que tarda iOS en bajar una hoja, con margen. */
const CLOSING_MS = 600;
let closingUntil = 0;

/**
 * iOS ignora una hoja que se abre mientras otra todavía baja, y ya no vuelve a mostrarla: la segunda espera.
 */
function useTurn(visible: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const wait = closingUntil - Date.now();
    const timer = wait > 0 ? setTimeout(() => setReady(true), wait) : undefined;
    if (!timer) setReady(true);
    return () => {
      clearTimeout(timer);
      closingUntil = Date.now() + CLOSING_MS;
      setReady(false);
    };
  }, [visible]);
  return visible && (ready || Platform.OS !== 'ios');
}

/** Hoja que sube desde abajo para confirmar algo o elegir de una lista. */
export default function Sheet({ visible, title, onClose, children, testID }: Props) {
  const { bottom } = useSafeAreaInsets();
  const shown = useTurn(visible);
  return (
    <Modal visible={shown} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.sheet} testID={testID} accessibilityViewIsModal>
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
