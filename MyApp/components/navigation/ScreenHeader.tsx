import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';

type Props = {
  title: string;
  onBack: () => void;
  backTestID?: string;
  /** Reemplaza el título a la vista, p. ej. por la foto y el nombre en un chat. */
  children?: React.ReactNode;
  /** Botón del lado derecho. */
  action?: React.ReactNode;
};

/** Encabezado de las pantallas que se abren encima de las pestañas. */
export default function ScreenHeader({ title, onBack, backTestID, children, action }: Props) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: top + spacing.xs }]}>
      <IconButton icon="chevron-back" accessibilityLabel="Regresar" testID={backTestID} onPress={onBack} />
      {children ? (
        <>
          <View accessible accessibilityRole="header" accessibilityLabel={title} style={styles.content}>{children}</View>
          {action}
        </>
      ) : (
        <>
          <AppText variant="headline" accessibilityRole="header" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          {action ?? <View style={styles.balance} />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  content: { flex: 1 },
  title: { flex: 1, textAlign: 'center' },
  /** Mismo ancho que el botón de regresar, para que el título quede al centro. */
  balance: { width: touchTarget },
});
