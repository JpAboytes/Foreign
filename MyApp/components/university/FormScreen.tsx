import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';
import MaxWidthContainer from '../MaxWidthContainer';

/** Pantalla que se desliza y deja libres el campo activo y el botón final cuando sale el teclado. */
export default function FormScreen({ children }: { children: React.ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'android' ? 'height' : undefined}
      // El encabezado queda fuera: sin contarlo, el teclado tapa el botón.
      keyboardVerticalOffset={headerHeight}
    >
      <MaxWidthContainer>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
        >
          {children}
        </ScrollView>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.xl },
});
