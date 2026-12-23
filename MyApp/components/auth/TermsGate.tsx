import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { TERMS_URL, PRIVACY_URL } from '../../services/auth';
import { spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import TextLink from '../ui/TextLink';

interface TermsGateProps {
  isLoading: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

// Se muestra tras entrar con Google/Apple (o con una cuenta que aún no acepta la versión vigente)
// y bloquea el acceso a la app hasta aceptar los Términos y Condiciones.
export default function TermsGate({ isLoading, onAccept, onDecline }: TermsGateProps) {
  return (
    <View style={styles.container}>
      <AppText variant="title" accessibilityRole="header">
        Términos y Condiciones
      </AppText>
      <AppText>
        Para usar Foreign debes aceptar los Términos y Condiciones. En Foreign no se tolera el contenido
        ofensivo ni el comportamiento abusivo: puedes reportar contenido y bloquear usuarios, y las cuentas
        que incumplan las reglas pueden ser suspendidas.
      </AppText>
      <View>
        <TextLink role="link" title="Leer los Términos y Condiciones" onPress={() => Linking.openURL(TERMS_URL)} />
        <TextLink role="link" title="Leer la Política de Privacidad" onPress={() => Linking.openURL(PRIVACY_URL)} />
      </View>
      <Button
        testID="terms-accept"
        title="Acepto los Términos y Condiciones"
        size="large"
        loading={isLoading}
        onPress={onAccept}
      />
      <Button title="No acepto, cerrar sesión" variant="secondary" size="large" disabled={isLoading} onPress={onDecline} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg },
});
