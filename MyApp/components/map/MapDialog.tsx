import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

type Action = { label: string; onPress: () => void; disabled?: boolean };

type Props = {
  visible: boolean;
  title: string;
  message?: string;
  cancel: Action;
  confirm?: Action;
  /** Lo que lleva atrás de Android; por defecto, cancelar. */
  onRequestClose?: () => void;
  children?: React.ReactNode;
};

/** Diálogo sobre el mapa con sus dos botones. */
export default function MapDialog({ visible, title, message, cancel, confirm, onRequestClose, children }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onRequestClose ?? cancel.onPress}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.scrim}>
        <View style={styles.card} accessibilityViewIsModal>
          <AppText variant="title" accessibilityRole="header">{title}</AppText>
          {!!message && <AppText>{message}</AppText>}
          {children}
          <View style={styles.buttons}>
            <Button title={cancel.label} variant="secondary" disabled={cancel.disabled} onPress={cancel.onPress} style={styles.button} />
            {confirm && (
              <Button title={confirm.label} disabled={confirm.disabled} onPress={confirm.onPress} style={styles.button} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.scrim },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    alignSelf: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  button: { flexGrow: 1, flexBasis: 120 },
});
