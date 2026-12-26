import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import CheckFields from '../../../components/admin/CheckFields';
import CampusLocationField, { LOCATION_ERROR } from '../../../components/admin/CampusLocationField';
import ResolveRequestScreen from '../../../components/admin/ResolveRequestScreen';
import SearchSelect from '../../../components/common/SearchSelect';
import AppText from '../../../components/ui/AppText';
import Button from '../../../components/ui/Button';
import ChoiceGroup from '../../../components/ui/ChoiceGroup';
import Field from '../../../components/ui/Field';
import Notice from '../../../components/ui/Notice';
import { useAdminUniversities, useUniversityRequests } from '../../../hooks/useAdminUniversities';
import { useApproveUniversity } from '../../../hooks/useApproveUniversity';
import type { AdminUniversity } from '../../../services/adminUniversityService';
import { spacing } from '../../../theme';
import { Alert } from '../../../utils/alerts';
import {
  CAMPUS_STATES, countWithoutCampus, mergeCampusChoices, outcomeText, parseCoordinates, people,
  withoutCampusWarning, type CampusChoice, type RequestedCampus, type RequestGroup,
} from '../../../utils/universityRequests';
import { universityKey } from '../../../utils/universities';

const NEW_CAMPUS = 'new';
const STATE_OPTIONS = CAMPUS_STATES.map((state) => ({ key: state, title: state }));

type NewCampus = { campus: string; city: string; state: string; location: string };
type NewCampusErrors = Partial<Record<keyof NewCampus, string>>;

/** La universidad que ya tiene ese dominio o ese nombre. */
const suggestUniversity = (group: RequestGroup, universities: AdminUniversity[]): AdminUniversity | undefined =>
  universities.find(({ domains }) => domains.some(({ domain }) => domain === group.domain)) ??
  universities.find(({ name, shortName }) =>
    group.requests.some((r) => [name, shortName].some((text) => universityKey(text) === universityKey(r.name))),
  );

const matchingCampus = (requested: RequestedCampus, university: AdminUniversity): string | null =>
  university.campuses.find(({ campus }) => universityKey(campus) === requested.key)?.id ?? null;

const explain = (group: RequestGroup, university: AdminUniversity): string => {
  const { domain, requests } = group;
  const { shortName } = university;
  if (!domain) return `Quien la pidió recibirá su aviso de que ${shortName} ya está en Foreign. No quedará verificado su correo.`;
  const approved = university.domains.some((d) => d.domain === domain)
    ? `${domain} ya está aprobado para ${shortName}.`
    : `Se aprueba ${domain} para ${shortName}.`;
  return requests.length === 1
    ? `${approved} La persona queda verificada y comparte Raites con el resto de ${shortName}.`
    : `${approved} Las ${requests.length} personas quedan verificadas y comparten Raites con el resto de ${shortName}.`;
};

export default function JoinUniversityScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const requests = useUniversityRequests();
  const universities = useAdminUniversities();
  const group = requests.items?.find((item) => item.requests.some(({ id }) => id === requestId));

  const [pickedUniversity, setPickedUniversity] = useState<string | null>(null);
  // Por campus pedido: el id de uno que existe, NEW_CAMPUS o null si se deja sin campus. Sin elegir, el del mismo nombre.
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const [created, setCreated] = useState<Record<string, NewCampus>>({});
  const [errors, setErrors] = useState<Record<string, NewCampusErrors>>({});

  const university =
    group &&
    (universities.items?.find(({ shortName }) => shortName === pickedUniversity) ??
      suggestUniversity(group, universities.items ?? []));

  const { saving, approve, leave } = useApproveUniversity((result) => {
    if (result.status === 'domain_taken') {
      Alert.alert('No se puede unir', `Ese dominio ya es de ${result.university}.`);
    } else if (result.status === 'university_not_found') {
      Alert.alert('Ya no existe', 'Elige otra universidad.');
      void universities.load();
    } else {
      Alert.alert('Revisa los datos', 'El servidor no aceptó uno de los campus.');
    }
  });

  const choiceFor = (requested: RequestedCampus): string | null => {
    const choice = picked[requested.key];
    return choice === undefined && university ? matchingCampus(requested, university) : (choice ?? null);
  };
  const newCampusFor = ({ key, campus, city, state }: RequestedCampus): NewCampus =>
    created[key] ?? { campus, city, state, location: '' };

  const editNewCampus = (requested: RequestedCampus, change: Partial<NewCampus>) => {
    const { key } = requested;
    setCreated((current) => ({ ...current, [key]: { ...newCampusFor(requested), ...current[key], ...change } }));
    setErrors((current) => {
      const next = { ...current[key] };
      for (const field of Object.keys(change) as (keyof NewCampus)[]) delete next[field];
      return { ...current, [key]: next };
    });
  };

  const submit = () => {
    if (!group || !university) return;
    const found: Record<string, NewCampusErrors> = {};
    const choices: CampusChoice[] = [];
    for (const requested of group.campuses) {
      const choice = choiceFor(requested);
      const request_ids = requested.requests.map(({ id }) => id);
      if (choice === NEW_CAMPUS) {
        const { campus, city, state, location } = newCampusFor(requested);
        const coordinates = parseCoordinates(location);
        const wrong: NewCampusErrors = {
          ...(universityKey(campus) ? {} : { campus: 'Escribe el campus.' }),
          ...(city.trim() ? {} : { city: 'Escribe la ciudad.' }),
          ...(coordinates ? {} : { location: LOCATION_ERROR }),
        };
        if (Object.keys(wrong).length) found[requested.key] = wrong;
        choices.push({ campus: campus.trim(), city: city.trim(), state, ...coordinates, request_ids });
      } else if (choice) {
        const existing = university.campuses.find(({ id }) => id === choice);
        if (existing) choices.push({ campus: existing.campus, request_ids });
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    const warning = withoutCampusWarning(
      countWithoutCampus(group, choices, university.campuses.map(({ campus }) => campus)),
    );
    Alert.alert(`¿Unir a ${university.shortName}?`, `${outcomeText(group)}${warning}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Unir',
        onPress: () =>
          void approve({ requestId: group.id, shortName: university.shortName, campuses: mergeCampusChoices(choices) }),
      },
    ]);
  };

  const count = group?.requests.length ?? 0;
  const failed = !requests.items || !universities.items ? (requests.error ?? universities.error) : null;

  return (
    <ResolveRequestScreen
      loading={!failed && (requests.loading || universities.loading)}
      error={failed}
      onRetry={() => {
        void requests.reload();
        void universities.reload();
      }}
      resolved={!group}
      onBack={leave}
    >
      {group && (
        <>
          <Notice
            icon="mail-outline"
            title={group.domain ?? 'Sin correo institucional'}
            text={
              group.domain
                ? `${people(count)} ${count === 1 ? 'confirmó' : 'confirmaron'} su correo.`
                : `Pidieron «${group.name}».`
            }
            announce={false}
          />
          <SearchSelect
            label="Universidad"
            placeholder="Elige una universidad"
            title="Elige una universidad"
            searchPlaceholder="Buscar universidad"
            icon="school-outline"
            options={(universities.items ?? []).map(({ shortName, name }) => ({
              key: shortName,
              title: shortName,
              subtitle: name,
            }))}
            selectedKey={university?.shortName}
            valueText={university && `${university.shortName}, ${university.name}`}
            onSelect={(shortName) => {
              setPickedUniversity(shortName);
              // Los campus elegidos eran de la otra universidad.
              setPicked({});
              setErrors({});
            }}
            testID="join-university"
          />
          {university && (
            <View style={styles.section}>
              <AppText variant="label" accessibilityRole="header">
                Campus de quienes lo piden
              </AppText>
              {group.campuses.map((requested) => {
                const choice = choiceFor(requested);
                const draft = newCampusFor(requested);
                const wrong = errors[requested.key] ?? {};
                return (
                  <View key={requested.key} style={styles.campus}>
                    <ChoiceGroup
                      label={
                        group.campuses.length === 1
                          ? `Pidieron «${requested.campus}».`
                          : `${requested.requests.length === 1 ? 'Pidió' : 'Pidieron'} «${requested.campus}» ${people(requested.requests.length)}.`
                      }
                      options={[
                        ...university.campuses.map(({ id, campus }) => ({
                          value: id,
                          label: `${university.shortName} ${campus}`,
                        })),
                        { value: NEW_CAMPUS, label: 'Crear otro campus' },
                      ]}
                      isSelected={(value) => value === choice}
                      onPress={(value) =>
                        setPicked((current) => ({ ...current, [requested.key]: value === choice ? null : value }))
                      }
                      testID={`join-campus-${requested.key}`}
                    />
                    {choice === NEW_CAMPUS && (
                      <View style={styles.form}>
                        <Field
                          label="Campus"
                          value={draft.campus}
                          onChangeText={(campus) => editNewCampus(requested, { campus })}
                          error={wrong.campus}
                          maxLength={100}
                          testID={`join-new-campus-${requested.key}`}
                        />
                        <Field
                          label="Ciudad"
                          value={draft.city}
                          onChangeText={(city) => editNewCampus(requested, { city })}
                          error={wrong.city}
                          maxLength={100}
                          testID={`join-new-city-${requested.key}`}
                        />
                        <SearchSelect
                          label="Estado"
                          placeholder="Elige el estado"
                          title="Elige el estado"
                          searchPlaceholder="Buscar estado"
                          icon="location-outline"
                          options={STATE_OPTIONS}
                          selectedKey={draft.state}
                          onSelect={(state) => editNewCampus(requested, { state })}
                          testID={`join-new-state-${requested.key}`}
                        />
                        <CampusLocationField
                          campus={draft.campus}
                          place={[university.name, draft.campus, draft.city, draft.state]}
                          value={draft.location}
                          onChange={(location) => editNewCampus(requested, { location })}
                          error={wrong.location}
                          testID={`join-new-location-${requested.key}`}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
          {university && (
            <Notice
              icon="information-circle-outline"
              title="Qué va a pasar"
              text={explain(group, university)}
              announce={false}
              testID="join-outcome"
            />
          )}
          <View style={styles.spacer} />
          {Object.values(errors).some((wrong) => Object.keys(wrong).length > 0) && <CheckFields />}
          <Button
            title={university ? `Unir a ${university.shortName}` : 'Unir'}
            size="large"
            loading={saving}
            disabled={!university}
            onPress={submit}
            testID="join-submit"
          />
        </>
      )}
    </ResolveRequestScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  campus: { gap: spacing.md },
  form: { gap: spacing.lg },
  spacer: { flexGrow: 1 },
});
