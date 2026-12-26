import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import SearchSelect from '../common/SearchSelect';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Field from '../ui/Field';
import { useCampuses } from '../../hooks/useCampuses';
import { campusLabel } from '../../services/campusService';
import { colors, spacing } from '../../theme';
import { NOT_AFFILIATED } from '../../utils/universities';

export interface CampusValue {
  /** null cuando la universidad se escribió a mano. */
  campusId: string | null;
  university: string;
}

interface Props {
  value: CampusValue;
  onChange: (value: CampusValue) => void;
  /** Abre la solicitud de universidad con lo que se buscó. Sin sesión no se puede pedir: ahí se escribe el nombre. */
  onRequest?: (name: string) => void;
  testID?: string;
}

export const UNIVERSITY_MAX_LENGTH = 100;

/** Selector de campus con buscador; si la universidad no está, se puede solicitar. */
export default function CampusPicker({ value, onChange, onRequest, testID = 'campus-picker' }: Props) {
  const { campuses, loading, error, reload } = useCampuses();
  const [custom, setCustom] = useState<string | null>(null);

  const selected = campuses.find((campus) => campus.id === value.campusId);

  return (
    <SearchSelect
      testID={testID}
      label="Tu campus"
      placeholder="Elige tu campus"
      title="Elige tu campus"
      searchPlaceholder="Buscar universidad o ciudad"
      icon="school-outline"
      options={campuses.map((campus) => ({
        key: campus.id,
        title: campusLabel(campus),
        subtitle: campus.university,
        keywords: `${campus.city} ${campus.state}`,
      }))}
      selectedKey={value.campusId ?? undefined}
      valueText={selected ? campusLabel(selected) : value.university}
      onSelect={(campusId) => {
        const campus = campuses.find((item) => item.id === campusId);
        if (campus) onChange({ campusId, university: campus.shortName });
        setCustom(null);
      }}
      loading={loading}
      error={error}
      onRetry={reload}
      renderFooter={(search, close) => {
        const typed = custom ?? (search || (value.campusId ? '' : value.university));
        return (
          <View style={styles.footer}>
            <Card style={styles.card}>
              <AppText variant="headline">¿No está tu universidad o tu campus?</AppText>
              <AppText variant="detail" color={colors.textMuted}>
                {onRequest
                  ? 'Pídenos que lo agreguemos. Lo revisamos y te avisamos.'
                  : 'Escríbela y termina tu registro. Al entrar podrás pedir que la agreguemos.'}
              </AppText>
              {onRequest ? (
                <Button
                  testID={`${testID}-request`}
                  title="Solicitar mi universidad"
                  onPress={() => {
                    // El selector es un modal: taparía la solicitud.
                    close();
                    onRequest(search.trim());
                  }}
                />
              ) : (
                <>
                  <Field
                    testID={`${testID}-custom-input`}
                    label="Nombre de tu universidad"
                    value={typed}
                    onChangeText={setCustom}
                    maxLength={UNIVERSITY_MAX_LENGTH}
                    style={styles.input}
                  />
                  <Button
                    testID={`${testID}-custom-save`}
                    title="Usar esta universidad"
                    disabled={!typed.trim()}
                    onPress={() => {
                      onChange({ campusId: null, university: typed.trim() });
                      setCustom(null);
                      close();
                    }}
                  />
                </>
              )}
            </Card>
            <AppText variant="caption" color={colors.textMuted} style={styles.disclaimer}>
              {NOT_AFFILIATED}
            </AppText>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  footer: { gap: spacing.lg, paddingTop: spacing.lg },
  card: { gap: spacing.md, padding: spacing.xl - spacing.xs },
  disclaimer: { paddingHorizontal: spacing.sm },
  input: { backgroundColor: colors.background },
});
