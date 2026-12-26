import React, { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';
import EmptyState from '../common/EmptyState';
import ErrorState from '../common/ErrorState';
import MaxWidthContainer from '../MaxWidthContainer';
import CardListSkeleton from '../ui/CardListSkeleton';

type Props = {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** La solicitud ya no está en revisión. */
  resolved: boolean;
  onBack: () => void;
  /** Cambia cuando un envío falla por un campo de arriba: el botón está al final y el error no se vería. */
  scrollUpKey?: number;
  children: React.ReactNode;
};

/** Marco de Activar y Unir: carga, error, solicitud ya resuelta y formulario. */
export default function ResolveRequestScreen({ loading, error, onRetry, resolved, onBack, scrollUpKey = 0, children }: Props) {
  const { bottom } = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (scrollUpKey) scroll.current?.scrollTo({ y: 0 });
  }, [scrollUpKey]);

  const renderBody = () => {
    if (loading) return <CardListSkeleton label="Cargando la solicitud" height={104} testID="resolve-loading" />;
    if (error) return <ErrorState message={error} onRetry={onRetry} />;
    if (resolved) {
      return (
        <View style={styles.centered}>
          <EmptyState
            icon="checkmark-done-outline"
            message="Esta solicitud ya se resolvió."
            action={{ label: 'Ver solicitudes', onPress: onBack }}
            testID="resolve-gone"
          />
        </View>
      );
    }
    return (
      <ScrollView
        ref={scroll}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
      >
        {children}
      </ScrollView>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'android' ? 'height' : undefined}>
      <MaxWidthContainer>{renderBody()}</MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center' },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
});
