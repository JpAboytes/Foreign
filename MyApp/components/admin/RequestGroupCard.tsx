import React from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { logError } from '../../services/monitoring';
import { colors, spacing } from '../../theme';
import { people, waitingTime, type RequestGroup } from '../../utils/universityRequests';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Card from '../ui/Card';
import TextLink from '../ui/TextLink';

type Props = {
  group: RequestGroup;
  onReject: () => void;
  onJoin: () => void;
  onActivate: () => void;
};

/** Con letra más grande que esto, los tres botones no caben en un renglón. */
const MAX_ROW_FONT_SCALE = 1.3;

/** Solicitudes de un mismo dominio, que se resuelven juntas. */
export default function RequestGroupCard({ group, onReject, onJoin, onActivate }: Props) {
  const { fontScale } = useWindowDimensions();
  const { domain } = group;
  const count = group.requests.length;
  const { label, late } = waitingTime(group.since);
  // Los botones se repiten en cada tarjeta: el lector de pantalla dice de cuál son.
  const target = domain ?? group.name;
  const buttonStyle = fontScale > MAX_ROW_FONT_SCALE ? undefined : styles.third;

  return (
    <Card style={styles.card} testID={`request-group-${target}`}>
      <View style={styles.top}>
        <AppText variant="headline" accessibilityRole="header" style={styles.title}>
          {domain ?? 'Sin correo institucional'}
        </AppText>
        <View style={styles.time}>
          <Ionicons name="time-outline" size={16} color={late ? colors.pink : colors.textMuted} />
          <AppText variant="caption" color={late ? colors.pink : colors.textMuted}>
            {label}
          </AppText>
        </View>
      </View>
      <AppText variant="detail">
        {domain
          ? `${people(count)} ${count === 1 ? 'confirmó' : 'confirmaron'} su correo`
          : 'La pide 1 persona. No quedará verificada.'}
      </AppText>
      <View style={styles.names}>
        {group.names.map((name) => (
          <View key={name.label} accessible accessibilityLabel={`${name.label}: ${people(name.count)}`} style={styles.name}>
            <AppText style={styles.title}>{name.label}</AppText>
            <AppText variant="detail" color={colors.textMuted}>
              {name.count}
            </AppText>
          </View>
        ))}
      </View>
      {domain && (
        <View style={styles.link}>
          <TextLink
            role="link"
            title={`Abrir ${domain}`}
            onPress={() => void Linking.openURL(`https://${domain}`).catch((e) => logError('Error al abrir el sitio', e))}
          />
        </View>
      )}
      <View style={buttonStyle ? styles.row : styles.column}>
        <Button
          title="Rechazar"
          variant="danger"
          accessibilityLabel={`Rechazar ${target}`}
          testID={`request-reject-${target}`}
          onPress={onReject}
          style={[styles.button, buttonStyle]}
        />
        <Button
          title="Unir"
          variant="secondary"
          accessibilityLabel={`Unir ${target}`}
          testID={`request-join-${target}`}
          onPress={onJoin}
          style={[styles.button, buttonStyle]}
        />
        <Button
          title="Activar"
          accessibilityLabel={`Activar ${target}`}
          testID={`request-activate-${target}`}
          onPress={onActivate}
          style={[styles.button, buttonStyle]}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg + spacing.xs },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  time: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  names: { gap: spacing.sm },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  /** El texto del enlace queda alineado con el resto de la tarjeta. */
  link: { flexDirection: 'row', marginLeft: -spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  column: { gap: spacing.sm },
  button: { paddingHorizontal: spacing.sm },
  third: { flex: 1 },
});
