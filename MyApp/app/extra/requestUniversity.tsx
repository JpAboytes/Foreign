import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import EmptyState from '../../components/common/EmptyState';
import SearchSelect from '../../components/common/SearchSelect';
import { UNIVERSITY_MAX_LENGTH } from '../../components/profile/CampusPicker';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import Field from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import TextLink from '../../components/ui/TextLink';
import CodeStep from '../../components/university/CodeStep';
import FormScreen from '../../components/university/FormScreen';
import { useUser } from '../../context/UserContext';
import { useCampuses } from '../../hooks/useCampuses';
import { useUniversityRequest } from '../../hooks/useUniversityRequest';
import { campusLabel, type Campus } from '../../services/campusService';
import { logError } from '../../services/monitoring';
import { colors, spacing, touchTarget } from '../../theme';
import { Alert } from '../../utils/alerts';
import { raitesEnabled } from '../../utils/features';
import { FOREIGN_ORIGIN, ORIGIN_STATES } from '../../utils/profileOptions';
import { NOT_AFFILIATED, universityKey } from '../../utils/universities';

const PLACE_MAX_LENGTH = 100;
const STATE_OPTIONS = ORIGIN_STATES.filter((state) => state !== FOREIGN_ORIGIN).map((state) => ({ key: state, title: state }));

export default function RequestUniversityScreen() {
  const { user } = useUser();
  if (user?.is_anonymous) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <EmptyState icon="school-outline" message="Crea una cuenta para solicitar tu universidad." testID="request-guest" />
      </View>
    );
  }
  return <RequestUniversity />;
}

function RequestUniversity() {
  const router = useRouter();
  const initial = useLocalSearchParams<{ name?: string; email?: string }>();
  const { campuses } = useCampuses();
  // A dónde ir al salir. Primero se deja de pedir confirmación y luego se navega.
  const [next, setNext] = useState<(() => void) | null>(null);
  const leaveTo = useCallback((go: () => void) => setNext(() => go), []);
  useEffect(() => {
    next?.();
  }, [next]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(drawer)/(tabs)/profile'));

  const saveCampus = async (campusId: string, university: string, then: () => void) => {
    try {
      await request.chooseCampus(campusId, university);
      leaveTo(then);
    } catch (e) {
      logError('Error guardando el campus', e);
      Alert.alert('No se guardó', 'Revisa tu conexión e inténtalo otra vez.');
    }
  };

  const request = useUniversityRequest({
    initial,
    onInReview: useCallback(() => leaveTo(() => router.dismissTo('/extra/universityRequest')), [leaveTo, router]),
    onCampusExists: ({ campusId, university }, email) => {
      if (!email) {
        Alert.alert('Tu campus ya está en Foreign', '¿Lo ponemos en tu perfil?', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Elegir', onPress: () => void saveCampus(campusId, university, goBack) },
        ]);
        return;
      }
      const verify = () => router.replace({ pathname: '/extra/verifyUniversity', params: { email } });
      Alert.alert('Tu universidad ya está en Foreign', 'Con ese correo puedes verificarte ahora.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Verificar',
          onPress: () => (request.hasCampus ? leaveTo(verify) : void saveCampus(campusId, university, verify)),
        },
      ]);
    },
    onFailed: (retry) =>
      Alert.alert('No se mandó tu solicitud', 'Tus datos siguen aquí. Revisa tu conexión e inténtalo otra vez.', [
        { text: 'Cerrar', style: 'cancel' },
        { text: 'Reintentar', onPress: retry },
      ]),
    onObjectionable: (message) => Alert.alert('Contenido no permitido', message),
  });
  const { fields, errors, change } = request;

  usePreventRemove(request.dirty && !next, ({ repeat }) => {
    Alert.alert(
      '¿Salir sin mandar tu solicitud?',
      'Se borrará lo que escribiste.',
      [
        { text: 'Seguir aquí', style: 'cancel' },
        { text: 'Salir', style: 'destructive', onPress: () => leaveTo(repeat) },
      ],
      { cancelable: true },
    );
  });

  if (request.loading) return <CardListSkeleton label="Cargando" height={72} count={5} testID="request-loading" />;

  if (request.step === 'code') {
    return (
      <FormScreen>
        <CodeStep
          code={request.code}
          confirmLabel="Confirmar y mandar"
          back={{ label: 'Cambiar mis datos', onPress: request.editFields }}
        />
      </FormScreen>
    );
  }

  const nameKey = universityKey(fields.name);
  const listed: Campus | undefined = nameKey
    ? campuses.find(({ shortName, university }) => [shortName, university].some((text) => universityKey(text) === nameKey))
    : undefined;

  return (
    <FormScreen>
      <AppText color={colors.textMuted}>Revisamos cada solicitud antes de agregarla y te avisamos el resultado.</AppText>
      <Field
        label="Nombre de la universidad"
        value={fields.name}
        onChangeText={(value) => change('name', value)}
        error={errors.name}
        maxLength={UNIVERSITY_MAX_LENGTH}
        testID="request-name"
      />
      {listed && (
        <Notice
          icon="school-outline"
          title={`${listed.shortName} ya está en Foreign`}
          text="¿Tu campus no aparece? Sigue y pídelo."
          testID="request-listed"
        >
          <SearchSelect
            testID="request-campuses"
            label="Tu campus"
            placeholder="Elige tu campus"
            title={`Campus de ${listed.shortName}`}
            searchPlaceholder="Buscar campus o ciudad"
            icon="school-outline"
            options={campuses
              .filter(({ shortName }) => shortName === listed.shortName)
              .map((campus) => ({ key: campus.id, title: campusLabel(campus), subtitle: `${campus.city}, ${campus.state}` }))}
            onSelect={(campusId) => void saveCampus(campusId, listed.shortName, goBack)}
            renderTrigger={(open) => (
              <View style={styles.pick}>
                <TextLink title={`Elegir un campus de ${listed.shortName}`} onPress={open} testID="request-pick-campus" />
              </View>
            )}
          />
        </Notice>
      )}
      <Field
        label="Campus"
        hint="Si solo tiene uno, escribe la ciudad."
        value={fields.campus}
        onChangeText={(value) => change('campus', value)}
        error={errors.campus}
        maxLength={PLACE_MAX_LENGTH}
        testID="request-campus"
      />
      <Field
        label="Ciudad"
        value={fields.city}
        onChangeText={(value) => change('city', value)}
        error={errors.city}
        maxLength={PLACE_MAX_LENGTH}
        testID="request-city"
      />
      <SearchSelect
        label="Estado"
        placeholder="Elige el estado"
        title="Estado"
        searchPlaceholder="Buscar estado"
        icon="location-outline"
        options={STATE_OPTIONS}
        selectedKey={fields.state || undefined}
        onSelect={(state) => change('state', state)}
        invalid={errors.state}
        testID="request-state"
      />
      {!request.withoutEmail && (
        <Field
          label="Correo de tu universidad"
          placeholder="nombre@tu-uni.mx"
          hint={
            request.needsCode
              ? 'Te mandaremos un código. No se lo mostramos a otras personas.'
              : 'Ya confirmaste este correo en tu cuenta. No necesitas otro código.'
          }
          value={fields.email}
          onChangeText={(value) => change('email', value)}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          testID="request-email"
        />
      )}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: request.withoutEmail }}
        accessibilityLabel="No tengo correo de mi universidad"
        onPress={() => request.setWithoutEmail(!request.withoutEmail)}
        style={({ pressed }) => [styles.checkbox, pressed && styles.pressed]}
        testID="request-without-email"
      >
        <Ionicons
          name={request.withoutEmail ? 'checkbox' : 'square-outline'}
          size={26}
          color={request.withoutEmail ? colors.primary : colors.text}
        />
        <AppText variant="label" style={styles.fill}>
          No tengo correo de mi universidad
        </AppText>
      </Pressable>
      {request.withoutEmail && (
        <Notice
          icon="information-circle-outline"
          title="Tu perfil no llevará la insignia"
          text={`Si la universidad es real, la agregamos. Para la insignia${raitesEnabled() ? ' y Raites' : ''} hace falta un correo institucional.`}
          testID="request-no-badge"
        />
      )}
      {!!errors.form && (
        <AppText variant="detail" color={colors.pink} accessibilityRole="alert" testID="request-error">
          {errors.form}
        </AppText>
      )}
      <Button
        title={request.needsCode ? 'Enviar código' : 'Mandar solicitud'}
        size="large"
        loading={request.submitting}
        onPress={request.submit}
        testID="request-submit"
      />
      <AppText variant="caption" color={colors.textMuted}>
        {NOT_AFFILIATED}
      </AppText>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centered: { justifyContent: 'center' },
  fill: { flex: 1 },
  /** El enlace trae su propio margen: así queda alineado con el texto del aviso. */
  pick: { alignSelf: 'flex-start', marginLeft: -spacing.md },
  checkbox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  pressed: { opacity: 0.75 },
});
