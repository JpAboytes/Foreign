import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import SearchSelect from '../common/SearchSelect';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Field from '../ui/Field';
import { useCampuses } from '../../hooks/useCampuses';
import { campusLabel } from '../../services/campusService';
import { colors, spacing } from '../../theme';

export interface CampusValue {
  /** null cuando la universidad se escribió a mano. */
  campusId: string | null;
  university: string;
}

interface Props {
  value: CampusValue;
  onChange: (value: CampusValue) => void;
  testID?: string;
}

const UNIVERSITY_MAX_LENGTH = 100;

/** Selector de campus con buscador; si la universidad no está, se puede escribir. */
export default function CampusPicker({ value, onChange, testID = 'campus-picker' }: Props) {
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
      renderFooter={(search, close) => (
        <Card style={styles.card}>
          <AppText variant="headline">¿No está tu universidad?</AppText>
          <AppText variant="detail" color={colors.textMuted}>
            Escríbela y sigue. Te sugeriremos gente por estado e intereses.
          </AppText>
          {custom === null ? (
            <Button
              testID={`${testID}-custom`}
              title="Escribir mi universidad"
              variant="secondary"
              onPress={() => setCustom(search || (value.campusId ? '' : value.university))}
            />
          ) : (
            <>
              <Field
                testID={`${testID}-custom-input`}
                label="Nombre de tu universidad"
                value={custom}
                onChangeText={setCustom}
                maxLength={UNIVERSITY_MAX_LENGTH}
                autoFocus
                style={styles.input}
              />
              <Button
                testID={`${testID}-custom-save`}
                title="Usar esta universidad"
                disabled={!custom.trim()}
                onPress={() => {
                  onChange({ campusId: null, university: custom.trim() });
                  setCustom(null);
                  close();
                }}
              />
            </>
          )}
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg, marginTop: spacing.lg },
  input: { backgroundColor: colors.background },
});
