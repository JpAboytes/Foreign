import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import Field from '../../components/ui/Field';
import LinkRow from '../../components/ui/LinkRow';
import Notice from '../../components/ui/Notice';
import TextLink from '../../components/ui/TextLink';
import CodeStep from '../../components/university/CodeStep';
import FormScreen from '../../components/university/FormScreen';
import StatusHero from '../../components/university/StatusHero';
import { useUser } from '../../context/UserContext';
import { useUniversityVerification } from '../../hooks/useUniversityVerification';
import { colors } from '../../theme';
import { Alert } from '../../utils/alerts';
import { formatFullDate } from '../../utils/dateOnly';
import { raitesEnabled } from '../../utils/features';
import { daysLeft } from '../../utils/universities';

export default function VerifyUniversityScreen() {
  const { user } = useUser();
  if (user?.is_anonymous) {
    return (
      <View style={styles.centered}>
        <EmptyState icon="school-outline" message="Crea una cuenta para verificar tu correo." testID="verify-guest" />
      </View>
    );
  }
  // Al abrir desde un aviso la sesión puede tardar un momento.
  if (!user) return <View style={styles.screen} />;
  return <VerifyUniversity userId={user.id} accountEmail={user.email} />;
}

function VerifyUniversity({ userId, accountEmail }: { userId: string; accountEmail?: string }) {
  const router = useRouter();
  const { email: initialEmail } = useLocalSearchParams<{ email?: string }>();

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(drawer)/(tabs)/profile');
  }, [router]);

  const onVerified = useCallback(
    ({ university, renewed, byCode }: { university: string; renewed: boolean; byCode: boolean }) => {
      if (renewed) {
        Alert.alert('Correo renovado', byCode ? `Tu insignia de ${university} dura otros 12 meses.` : `Tu insignia de ${university} sigue vigente.`);
      } else {
        Alert.alert(
          'Correo verificado',
          `Tu perfil ya muestra la insignia de ${university}${raitesEnabled() ? ' y puedes usar Raites' : ''}.` +
            // Sin código, los 12 meses cuentan desde que confirmó el correo de su cuenta.
            (byCode ? ' Dura 12 meses.' : ''),
        );
      }
      leave();
    },
    [leave],
  );
  const openRequest = () => router.push('/extra/universityRequest');
  const v = useUniversityVerification({
    userId,
    accountEmail,
    initialEmail,
    onVerified,
    onInReview: useCallback(() => router.dismissTo('/extra/universityRequest'), [router]),
  });
  const requestUniversity = (email = '') =>
    router.push({ pathname: '/extra/requestUniversity', params: email ? { email: email.trim() } : {} });

  if (v.loading) return <CardListSkeleton label="Cargando tu verificación" height={104} count={2} />;
  if (v.failed) {
    return (
      <View style={styles.centered} testID="verify-load-error">
        <ErrorState message="No pudimos cargar tu verificación." onRetry={v.reload} />
      </View>
    );
  }

  const renderStep = () => {
    const { verification } = v;
    if (v.step === 'code') {
      return <CodeStep code={v.code} confirmLabel="Verificar" back={{ label: 'Usar otro correo', onPress: v.useOtherEmail }} />;
    }

    if (v.step === 'status' && verification?.expiresAt) {
      const expiring = verification.status === 'expiring';
      return (
        <>
          <StatusHero
            icon="shield-checkmark-outline"
            title="Correo verificado"
            text={`Confirmaste ${verification.email}. Tu insignia dice ${verification.university}.`}
          />
          <Notice
            icon="time-outline"
            tone={expiring ? 'bad' : 'info'}
            announce={false}
            title={`Vence el ${formatFullDate(new Date(verification.expiresAt))}`}
            text={
              expiring
                ? `Te ${daysLeft(verification.expiresAt) === '1 día' ? 'queda' : 'quedan'} ${daysLeft(verification.expiresAt)}. ` +
                  `Renueva para conservar la insignia${raitesEnabled() ? ' y seguir usando Raites' : ''}.`
                : undefined
            }
            testID="verify-expires"
          />
          {expiring && (
            <Button title="Renovar mi correo" size="large" loading={v.sending} onPress={v.renew} testID="verify-renew" />
          )}
          <Button title="Usar otro correo" variant="secondary" disabled={v.sending} onPress={v.useOtherEmail} testID="verify-change" />
          <AppText variant="detail" color={colors.textMuted}>
            Esto comprueba que tienes acceso al correo. No comprueba tu identidad ni tu inscripción.
          </AppText>
        </>
      );
    }

    const unknown = v.step === 'unknown';
    return (
      <>
        <AppText variant="title" accessibilityRole="header">
          ¿Cuál es tu correo de la universidad?
        </AppText>
        <AppText color={colors.textMuted}>
          Te mandaremos un código de 6 dígitos. No se lo mostramos a otras personas.
        </AppText>
        {v.requestOpen && (
          <LinkRow
            icon="time-outline"
            title="Tu universidad está en revisión"
            text="Ve tu solicitud."
            onPress={openRequest}
            testID="verify-in-review"
          />
        )}
        <Field
          label="Correo de la universidad"
          placeholder="nombre@tu-uni.mx"
          value={v.email}
          onChangeText={v.setEmail}
          error={v.emailError ?? undefined}
          editable={!v.sending}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={v.send}
          testID="verify-email"
        />
        {unknown ? (
          <>
            <Notice
              icon="school-outline"
              title={`Todavía no tenemos ${v.domain}`}
              text="Si es de tu universidad, solicítala. Usaremos este mismo correo."
              testID="verify-unknown"
            />
            <Button title="Solicitar mi universidad" size="large" onPress={() => requestUniversity(v.email)} testID="verify-request" />
            <Button title="Usar otro correo" variant="secondary" onPress={v.useOtherEmail} testID="verify-change" />
          </>
        ) : (
          <>
            <Button
              title="Enviar código"
              size="large"
              loading={v.sending}
              disabled={!v.email.trim()}
              onPress={v.send}
              testID="verify-send"
            />
            {!v.requestOpen && (
              <TextLink title="Mi universidad no está en Foreign" onPress={() => requestUniversity()} testID="verify-not-listed" />
            )}
          </>
        )}
      </>
    );
  };

  return <FormScreen>{renderStep()}</FormScreen>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});
