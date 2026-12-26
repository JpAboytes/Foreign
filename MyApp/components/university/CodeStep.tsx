import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnnouncement } from '../../hooks/useAnnouncement';
import { CODE_LENGTH, type EmailCode } from '../../hooks/useEmailCode';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import CodeField from '../ui/CodeField';

const countdown = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

type Props = {
  code: EmailCode;
  confirmLabel: string;
  /** Regresar a cambiar el correo o los datos. */
  back: { label: string; onPress: () => void };
};

/** Paso de escribir el código que llegó al correo de la universidad. */
export default function CodeStep({ code, confirmLabel, back }: Props) {
  const { error, busy, resendIn } = code;
  useAnnouncement(error);
  return (
    <>
      <AppText variant="title" accessibilityRole="header">
        Escribe el código
      </AppText>
      <AppText color={colors.textMuted}>Lo mandamos a {code.email}. Vence en 10 minutos.</AppText>
      <CodeField value={code.code} length={CODE_LENGTH} onChange={code.setCode} invalid={!!error} testID="verify-code" />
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
        title={confirmLabel}
        size="large"
        loading={busy === 'confirming'}
        disabled={!code.canConfirm || busy === 'sending'}
        onPress={code.confirm}
        testID="verify-confirm"
      />
      <View style={styles.other}>
        <Button
          title={resendIn > 0 ? `Reenviar código en ${countdown(resendIn)}` : 'Reenviar código'}
          variant="secondary"
          loading={busy === 'sending'}
          disabled={resendIn > 0 || busy === 'confirming'}
          onPress={code.resend}
          testID="verify-resend"
        />
        <Button
          title={back.label}
          variant="secondary"
          disabled={busy !== null}
          onPress={back.onPress}
          testID="verify-other-email"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  other: { gap: spacing.md, paddingTop: spacing.sm },
});
