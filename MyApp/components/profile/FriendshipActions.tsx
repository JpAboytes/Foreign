import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { FollowStatus } from '../../services/profileService';
import { spacing } from '../../theme';
import Button from '../ui/Button';

type Props = {
  status: FollowStatus;
  onAdd: () => void;
  onAccept: () => void;
  onReject: () => void;
  onRemove: () => void;
};

/** Botones de amistad según cómo van: agregar, esperar, contestar o eliminar. */
export default function FriendshipActions({ status, onAdd, onAccept, onReject, onRemove }: Props) {
  const renderButtons = () => {
    if (status.isFriend) {
      return <Button title="Eliminar amigo" icon="person-remove-outline" variant="secondary" onPress={onRemove} style={styles.button} />;
    }
    if (status.isRequested) {
      return (
        <>
          <Button title="Rechazar" icon="close" variant="secondary" onPress={onReject} style={styles.button} />
          <Button title="Aceptar" icon="checkmark" onPress={onAccept} style={styles.button} />
        </>
      );
    }
    if (status.isPending) {
      return <Button title="Solicitud enviada" icon="time-outline" variant="secondary" disabled onPress={() => {}} style={styles.button} />;
    }
    return <Button title="Agregar" icon="person-add-outline" onPress={onAdd} style={styles.button} />;
  };

  return <View style={styles.row}>{renderButtons()}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingHorizontal: spacing.xl },
  button: { flexGrow: 1, flexBasis: 120 },
});
