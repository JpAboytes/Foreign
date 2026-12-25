import React, { useCallback } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import CodeField from '../../components/raites/CodeField';
import { whenRaitesEnabled } from '../../components/raites/whenRaitesEnabled';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { CODE_LENGTH, useUniversityVerification } from '../../hooks/useUniversityVerification';
import { colors, spacing } from '../../theme';

const countdown = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function VerifyUniversityScreen() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();

  const onVerified = useCallback(
    (university: string) => {
      Alert.alert('Correo verificado', `Ya puedes usar Raites con la gente de ${university}.`);
      if (router.canGoBack()) router.back();
      else router.replace('/extra/raites');
    },
    [router],
  );
  const verification = useUniversityVerification(onVerified);
  const { step, email, code, error, busy, resendIn } = verification;
  // En el paso del correo lo anuncia el campo.
  useAnnouncement(step === 'email' ? null : error);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'android' ? 'height' : undefined}>
      <MaxWidthContainer>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}
        >
          {step === 'email' ? (
            <>
              <AppText variant="title" accessibilityRole="header">
                ¿Cuál es tu correo de la universidad?
              </AppText>
              <AppText color={colors.textMuted}>
                Te mandaremos un código de 6 dígitos. No se lo mostramos a otras personas.
              </AppText>
              <Field
                label="Correo de la universidad"
                placeholder="nombre@tu-uni.mx"
                value={email}
                onChangeText={verification.setEmail}
                error={error ?? undefined}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="send"
                onSubmitEditing={verification.send}
                testID="verify-email"
              />
              <Button
                title="Enviar código"
                size="large"
                loading={busy === 'sending'}
                disabled={!email.trim()}
                onPress={verification.send}
                testID="verify-send"
              />
            </>
          ) : (
            <>
              <AppText variant="title" accessibilityRole="header">
                Escribe el código
              </AppText>
              <AppText color={colors.textMuted}>Lo mandamos a {email.trim()}. Vence en 10 minutos.</AppText>
              <CodeField
                value={code}
                length={CODE_LENGTH}
                onChange={verification.setCode}
                invalid={!!error}
                testID="verify-code"
              />
              {error ? (
                <AppText variant="detail" color={colors.pink} accessibilityLiveRegion="polite" testID="verify-error">
                  {error}
                </AppText>
              ) : (
                <AppText variant="detail" color={colors.textMuted}>
                  Revisa también el correo no deseado.
                </AppText>
              )}
              <Button
                title="Verificar"
                size="large"
                loading={busy === 'confirming'}
                disabled={!verification.canConfirm || busy === 'sending'}
                onPress={verification.confirm}
                testID="verify-confirm"
              />
              <View style={styles.other}>
                <Button
                  title={resendIn > 0 ? `Reenviar código en ${countdown(resendIn)}` : 'Reenviar código'}
                  variant="secondary"
                  loading={busy === 'sending'}
                  disabled={resendIn > 0 || busy === 'confirming'}
                  onPress={verification.send}
                  testID="verify-resend"
                />
                <Button
                  title="Usar otro correo"
                  variant="secondary"
                  disabled={busy !== null}
                  onPress={verification.useOtherEmail}
                  testID="verify-other-email"
                />
              </View>
            </>
          )}
        </ScrollView>
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

export default whenRaitesEnabled(VerifyUniversityScreen);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.xl },
  other: { gap: spacing.md, paddingTop: spacing.sm },
});
