import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Person from '../ui/Person';

type Props = {
  name: string;
  photo?: string;
  /** `pending`: te mandó una solicitud y falta tu respuesta. `sent`: se la mandaste tú y falta la suya. */
  status: 'none' | 'pending' | 'sent' | 'friend';
  busy: boolean;
  onAdd: () => void;
  onAccept: () => void;
  onReject: () => void;
};

/** Una persona en «Buscar amigos», con lo que puedes hacer según su estado. */
export default function FriendSearchRow({ name, photo, status, busy, onAdd, onAccept, onReject }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Person
          name={name}
          photo={photo}
          detail={status === 'pending' ? 'Te mandó una solicitud' : undefined}
          size={48}
          style={styles.grow}
        />
        {status === 'friend' && (
          <AppText variant="label" color={colors.textMuted}>
            Amigos
          </AppText>
        )}
        {status === 'sent' && (
          <AppText variant="label" color={colors.textMuted}>
            Solicitud enviada
          </AppText>
        )}
        {status === 'none' && (
          <Button
            title="Agregar"
            accessibilityLabel={`Agregar a ${name}`}
            loading={busy}
            onPress={onAdd}
          />
        )}
      </View>
      {status === 'pending' && (
        <View style={styles.row}>
          <Button
            title="Aceptar"
            accessibilityLabel={`Aceptar a ${name}`}
            loading={busy}
            onPress={onAccept}
            style={styles.grow}
          />
          <Button
            title="Rechazar"
            accessibilityLabel={`Rechazar a ${name}`}
            variant="secondary"
            disabled={busy}
            onPress={onReject}
            style={styles.grow}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
});
