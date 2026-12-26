import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import { mapsSearchUrl } from '../../utils/universityRequests';
import Field from '../ui/Field';
import TextLink from '../ui/TextLink';

type Props = {
  value: string;
  onChange: (text: string) => void;
  error?: string;
  /** Universidad, campus, ciudad y estado para buscar en el mapa. */
  place: string[];
  campus: string;
  /** Dentro de una tarjeta, donde el fondo normal del campo no se distingue. */
  onCard?: boolean;
  testID?: string;
};

export const LOCATION_ERROR = 'Pega la latitud y la longitud, como 31.8650, -116.6210.';

/** Coordenadas de un campus nuevo, pegadas desde Google Maps. */
export default function CampusLocationField({ value, onChange, error, place, campus, onCard = false, testID }: Props) {
  return (
    <View>
      <Field
        label="Ubicación"
        placeholder="31.8650, -116.6210"
        value={value}
        onChangeText={onChange}
        error={error}
        hint={value ? undefined : 'Pega las coordenadas desde el mapa.'}
        autoCorrect={false}
        style={onCard && [styles.onCard, !!error && styles.invalid]}
        testID={testID}
      />
      <View style={styles.link}>
        <TextLink
          role="link"
          title="Buscar en Google Maps"
          accessibilityLabel={`Buscar ${campus} en Google Maps`}
          onPress={() => void Linking.openURL(mapsSearchUrl(...place)).catch((e) => logError('Error al abrir Google Maps', e))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  onCard: { backgroundColor: colors.background, borderColor: colors.background },
  invalid: { borderColor: colors.pink },
  link: { flexDirection: 'row', marginLeft: -spacing.md },
});
