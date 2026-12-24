import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors } from '../../theme';
import ScreenHeader from '../navigation/ScreenHeader';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  testID?: string;
}

/** Modal a pantalla completa con encabezado y botón de regresar (también el de Android). */
export default function FullScreenModal({ visible, title, onClose, children, testID }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <Modal
      visible={visible}
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        testID={testID}
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScreenHeader title={title} onBack={onClose} backTestID={testID && `${testID}-close`} />
        {children}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
