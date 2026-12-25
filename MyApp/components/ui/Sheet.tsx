import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
/** La hoja que está arriba o bajando, y las que esperan. */
let current: object | null = null;
const waiting: (() => void)[] = [];

/** iOS ignora una hoja que se abre mientras otra está arriba o bajando, y ya no la muestra: espera su turno. */
function useTurn(visible: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!visible || Platform.OS !== 'ios') return;
    const turn = {};
    const open = () => {
      current = turn;
      setReady(true);
    };
    if (current) waiting.push(open);
    else open();
    return () => {
      setReady(false);
      const place = waiting.indexOf(open);
      if (place >= 0) waiting.splice(place, 1);
      if (current !== turn) return;
      setTimeout(() => {
        current = null;
        waiting.shift()?.();
      }, CLOSING_MS);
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
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.sheet} testID={testID} accessibilityViewIsModal onAccessibilityEscape={onClose}>
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
          >
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
