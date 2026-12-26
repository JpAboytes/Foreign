import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import Notice from '../../components/ui/Notice';
import FormScreen from '../../components/university/FormScreen';
import StatusHero from '../../components/university/StatusHero';
import { useUser } from '../../context/UserContext';
import { useMyUniversityRequest } from '../../hooks/useMyUniversityRequest';
import type { UniversityRequest } from '../../services/universityService';
import { colors, spacing } from '../../theme';
import { raitesEnabled } from '../../utils/features';
import { NOT_AFFILIATED, universityKey } from '../../utils/universities';

const placeOf = ({ campus, city, state }: UniversityRequest): string =>
  [campus, ...(universityKey(campus) === universityKey(city) ? [] : [city]), state].join(', ');

export default function UniversityRequestScreen() {
  const router = useRouter();
  const { user } = useUser();
  const { request, loading, failed, reload } = useMyUniversityRequest(user?.id);
  const askAgain = () => router.push('/extra/requestUniversity');

  if (loading) return <CardListSkeleton label="Cargando tu solicitud" height={160} count={2} testID="my-request-loading" />;
  if (!request) {
    return (
      <View style={styles.centered}>
        {failed ? (
          <ErrorState message="No pudimos cargar tu solicitud." onRetry={reload} />
        ) : (
          <EmptyState
            icon="school-outline"
            message="No tienes ninguna solicitud."
            action={{ label: 'Solicitar mi universidad', onPress: askAgain }}
            testID="my-request-empty"
          />
        )}
      </View>
    );
  }

  const { status, email, name, rejectionReason } = request;
  const details: [string, string][] = [['Universidad', name], ['Campus', placeOf(request)]];
  if (email) details.push(['Correo', status === 'in_review' ? `${email}, confirmado` : email]);
  else if (status === 'in_review') details.push(['Correo', 'Sin correo institucional']);

  const card = (
    <Card style={styles.card}>
      {details.map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={styles.detail}>
          <AppText variant="caption" color={colors.textMuted}>
            {label}
          </AppText>
          <AppText>{value}</AppText>
        </View>
      ))}
    </Card>
  );

  if (status === 'approved') {
    return (
      <FormScreen>
        <StatusHero icon="checkmark-circle-outline" title="Tu universidad ya está en Foreign" text="Gracias por pedirla." />
        {card}
        <Button
          title="Ver mi perfil"
          size="large"
          onPress={() => router.dismissTo('/(drawer)/(tabs)/profile')}
          testID="my-request-profile"
        />
      </FormScreen>
    );
  }

  if (status === 'rejected') {
    return (
      <FormScreen>
        <StatusHero
          icon="alert-circle-outline"
          tone="bad"
          title="No pudimos agregar tu universidad"
          text="Revisa el motivo. Si algo estaba mal, corrígelo y manda otra solicitud."
        />
        {!!rejectionReason && (
          <Notice icon="chatbox-outline" announce={false} title="Motivo" text={rejectionReason} testID="my-request-reason" />
        )}
        {card}
        {!!email && (
          <AppText variant="detail" color={colors.textMuted}>
            Borraremos este correo 30 días después de la respuesta.
          </AppText>
        )}
        <View style={styles.spacer} />
        <Button title="Pedir otra vez" size="large" onPress={askAgain} testID="my-request-again" />
      </FormScreen>
    );
  }

  if (status === 'awaiting_code') {
    return (
      <FormScreen>
        <StatusHero
          icon="mail-outline"
          title="Falta confirmar tu correo"
          text="Tu solicitud todavía no se manda. Pide un código para terminar."
        />
        {card}
        <View style={styles.spacer} />
        <Button title="Terminar mi solicitud" size="large" onPress={askAgain} testID="my-request-finish" />
      </FormScreen>
    );
  }

  const waiting = raitesEnabled()
    ? 'Mientras tanto puedes usar el resto de Foreign. Para Raites hay que esperar.'
    : 'Mientras tanto puedes usar Foreign.';
  return (
    <FormScreen>
      <StatusHero
        icon="time-outline"
        title="Estamos revisando tu universidad"
        text="Buscamos responder en 48 horas. Te mandaremos un aviso con el resultado."
      />
      {card}
      <AppText variant="detail" color={colors.textMuted} testID="my-request-waiting">
        {email ? waiting : 'Cuando la activemos podrás verificar tu correo, si ya lo tienes.'}
      </AppText>
      <View style={styles.spacer} />
      <AppText variant="caption" color={colors.textMuted}>
        {NOT_AFFILIATED}
      </AppText>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
  card: { gap: spacing.md, padding: spacing.xl - spacing.xs },
  detail: { gap: spacing.xs },
  spacer: { flexGrow: 1 },
});
