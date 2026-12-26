import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import CheckFields from '../../../components/admin/CheckFields';
import CampusLocationField, { LOCATION_ERROR } from '../../../components/admin/CampusLocationField';
import ResolveRequestScreen from '../../../components/admin/ResolveRequestScreen';
import AppText from '../../../components/ui/AppText';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Field from '../../../components/ui/Field';
import Notice from '../../../components/ui/Notice';
import TextLink from '../../../components/ui/TextLink';
import { useUniversityRequests } from '../../../hooks/useAdminUniversities';
import { useApproveUniversity } from '../../../hooks/useApproveUniversity';
import { colors, spacing } from '../../../theme';
import { Alert } from '../../../utils/alerts';
import { formatOrigin } from '../../../utils/profileOptions';
import {
  countWithoutCampus, outcomeText, parseCoordinates, people, withoutCampusWarning, type RequestedCampus,
} from '../../../utils/universityRequests';
import { universityKey } from '../../../utils/universities';

type Errors = { name?: string; shortName?: string; domain?: string; campuses?: string; locations?: Record<string, string> };

const requestedBy = ({ city, state, requests }: RequestedCampus): string =>
  `${formatOrigin({ origin: city, originState: state })} · ${requests.length === 1 ? 'Lo pidió' : 'Lo pidieron'} ${people(requests.length)}`;

export default function ActivateUniversityScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { items, loading, error, reload } = useUniversityRequests();
  const group = items?.find(({ requests }) => requests.some(({ id }) => id === requestId));

  // null mientras no se edite: se propone el nombre que más escribieron.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [shortName, setShortName] = useState('');
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [scrollUpKey, setScrollUpKey] = useState(0);

  const name = typedName ?? group?.name ?? '';
  const campuses = group?.campuses.filter(({ key }) => !removed.includes(key)) ?? [];
  const removedCampuses = group?.campuses.filter(({ key }) => removed.includes(key)) ?? [];

  const showErrors = (found: Errors) => {
    setErrors(found);
    if (found.name || found.shortName || found.domain) setScrollUpKey((key) => key + 1);
  };

  const { saving, approve, leave } = useApproveUniversity((result) => {
    switch (result.status) {
      case 'short_name_taken':
        showErrors({
          shortName: `${result.university} ya es de ${result.name}. Usa otras, como «${shortName.trim()} ${campuses[0]?.city ?? ''}».`,
        });
        break;
      case 'name_taken':
        showErrors({ name: `Ya está registrada como ${result.university}. Regresa y usa «Unir».` });
        break;
      case 'domain_taken':
        showErrors({ domain: `Ese dominio ya es de ${result.university}. Regresa y usa «Unir».` });
        break;
      default:
        Alert.alert('Revisa los datos', 'El servidor no aceptó el nombre, las siglas o un campus.');
    }
  });

  const submit = () => {
    if (!group) return;
    const found: Errors = {};
    if (!universityKey(name)) found.name = 'Escribe el nombre de la universidad.';
    if (!universityKey(shortName)) found.shortName = 'Escribe las siglas.';
    if (campuses.length === 0) found.campuses = 'Deja al menos un campus.';
    const badLocations = campuses.filter(({ key }) => !parseCoordinates(locations[key] ?? ''));
    if (badLocations.length) found.locations = Object.fromEntries(badLocations.map(({ key }) => [key, LOCATION_ERROR]));
    showErrors(found);
    if (Object.keys(found).length) return;

    const choices = campuses.map(({ key, campus, city, state, requests }) => ({
      campus,
      city,
      state,
      ...parseCoordinates(locations[key]!)!,
      request_ids: requests.map(({ id }) => id),
    }));
    const warning = withoutCampusWarning(countWithoutCampus(group, choices));
    Alert.alert(`¿Activar ${shortName.trim()}?`, `Saldrá en el selector de todos. ${outcomeText(group)}${warning}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Activar',
        onPress: () =>
          void approve({ requestId: group.id, shortName: shortName.trim(), name: name.trim(), campuses: choices }),
      },
    ]);
  };

  return (
    <ResolveRequestScreen
      loading={loading}
      error={group ? null : error}
      onRetry={reload}
      resolved={!group}
      onBack={leave}
      scrollUpKey={scrollUpKey}
    >
      <Field
        label="Nombre"
        value={name}
        onChangeText={(text) => {
          setTypedName(text);
          setErrors((current) => ({ ...current, name: undefined }));
        }}
        error={errors.name}
        maxLength={200}
        testID="activate-name"
      />
      <Field
        label="Siglas"
        placeholder="Como la conocen sus estudiantes"
        value={shortName}
        onChangeText={(text) => {
          setShortName(text);
          setErrors((current) => ({ ...current, shortName: undefined }));
        }}
        error={errors.shortName}
        hint="Así sale en la insignia y en el selector. No se pueden repetir."
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={40}
        testID="activate-short-name"
      />
      {group?.domain ? (
        <View style={styles.section}>
          <AppText variant="label">Dominio que se aprueba</AppText>
          <Notice
            icon="mail-outline"
            title={group.domain}
            text={errors.domain ?? `Solo este. Un subdominio, como alumnos.${group.domain}, se aprueba aparte.`}
            tone={errors.domain ? 'bad' : 'info'}
            announce={!!errors.domain}
            testID="activate-domain"
          />
        </View>
      ) : (
        <Notice
          icon="mail-outline"
          title="Sin correo institucional"
          text="No se aprueba ningún dominio. Lo puedes agregar después en Universidades."
          announce={false}
        />
      )}
      <AppText variant="headline" accessibilityRole="header" style={styles.heading}>
        Campus que se crean
      </AppText>
      {campuses.map((item) => (
        <Card key={item.key} style={styles.campus}>
          <View style={styles.campusTop}>
            <AppText variant="headline" style={styles.campusName}>
              {item.campus}
            </AppText>
            <TextLink
              title="Quitar"
              accessibilityLabel={`Quitar ${item.campus}`}
              onPress={() => setRemoved((current) => [...current, item.key])}
              testID={`activate-remove-${item.key}`}
            />
          </View>
          <AppText variant="detail" color={colors.textMuted}>
            {requestedBy(item)}
          </AppText>
          <CampusLocationField
            onCard
            campus={item.campus}
            place={[name, item.campus, item.city, item.state]}
            value={locations[item.key] ?? ''}
            onChange={(text) => {
              setLocations((current) => ({ ...current, [item.key]: text }));
              setErrors(({ locations: old, ...rest }) => {
                const { [item.key]: _fixed, ...others } = old ?? {};
                return { ...rest, locations: others };
              });
            }}
            error={errors.locations?.[item.key]}
            testID={`activate-location-${item.key}`}
          />
        </Card>
      ))}
      {!!errors.campuses && campuses.length === 0 && (
        <Notice icon="alert-circle-outline" tone="bad" title={errors.campuses} />
      )}
      {removedCampuses.map((item) => (
        <TextLink
          key={item.key}
          title={`Volver a agregar ${item.campus}`}
          onPress={() => setRemoved((current) => current.filter((key) => key !== item.key))}
          testID={`activate-restore-${item.key}`}
        />
      ))}
      {Object.keys(errors.locations ?? {}).length > 0 && <CheckFields />}
      <Button title="Activar universidad" size="large" loading={saving} onPress={submit} testID="activate-submit" />
    </ResolveRequestScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  heading: { marginTop: spacing.sm },
  campus: { gap: spacing.sm, padding: spacing.lg + spacing.xs },
  campusTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginRight: -spacing.md },
  campusName: { flex: 1 },
});
