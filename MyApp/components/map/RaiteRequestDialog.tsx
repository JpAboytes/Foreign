import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FriendsStatus, MapFriend } from '../../hooks/useMapData';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Person from '../ui/Person';
import MapDialog from './MapDialog';

type Props = {
  /** Paso abierto; null lo cierra. */
  step: 'destination' | 'friends' | null;
  friends: MapFriend[];
  friendsStatus: FriendsStatus;
  onRetryFriends: () => void;
  selectedFriends: string[];
  onToggle: (friendId: string) => void;
  onConfirmDestination: () => void;
  onCancelDestination: () => void;
  /** Atrás de Android: solo cierra. */
  onCloseDestination: () => void;
  onCancelFriends: () => void;
  onSend: () => void;
  sending: boolean;
};

/** Pedir raite: confirmar el destino y elegir amigos. Es un solo diálogo porque iOS no abre uno mientras cierra otro. */
export default function RaiteRequestDialog({
  step, friends, friendsStatus, onRetryFriends, selectedFriends, onToggle,
  onConfirmDestination, onCancelDestination, onCloseDestination, onCancelFriends, onSend, sending,
}: Props) {
  if (step !== 'friends') {
    return (
      <MapDialog
        visible={step === 'destination'}
        title="¿Vas para allá?"
        message="Vas a pedir raite al punto que tocaste en el mapa."
        cancel={{ label: 'Cancelar', onPress: onCancelDestination }}
        confirm={{ label: 'Elegir amigos', onPress: onConfirmDestination }}
        onRequestClose={onCloseDestination}
      />
    );
  }

  const canChoose = friends.length > 0;

  const renderFriends = () => {
    if (canChoose) {
      return (
        <ScrollView style={styles.list}>
          {friends.map((friend) => {
            const checked = selectedFriends.includes(friend.id);
            return (
              <Pressable
                key={friend.id}
                disabled={sending}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled: sending }}
                accessibilityLabel={friend.name}
                style={({ pressed }) => [styles.friend, pressed && styles.pressed]}
                onPress={() => onToggle(friend.id)}
              >
                <Person name={friend.name} photo={friend.photo} style={styles.person} />
                <Ionicons
                  name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                  size={26}
                  color={checked ? colors.primary : colors.textMuted}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      );
    }
    if (friendsStatus === 'error') {
      return (
        <View style={styles.error}>
          <AppText color={colors.textMuted}>No pudimos cargar a tus amigos.</AppText>
          <Button title="Reintentar" onPress={onRetryFriends} />
        </View>
      );
    }
    return (
      <AppText color={colors.textMuted}>
        {friendsStatus === 'loading'
          ? 'Cargando a tus amigos…'
          : 'Todavía no tienes amigos en Foreign. Agrega a alguien para poder pedirle raite.'}
      </AppText>
    );
  };

  return (
    <MapDialog
      visible
      title="¿A quién le pides raite?"
      cancel={{ label: canChoose ? 'Cancelar' : 'Cerrar', onPress: onCancelFriends, disabled: sending }}
      // Con el envío en curso, atrás tampoco lo cierra.
      onRequestClose={() => !sending && onCancelFriends()}
      confirm={canChoose ? { label: 'Pedir raite', disabled: selectedFriends.length === 0, loading: sending, onPress: onSend } : undefined}
    >
      {renderFriends()}
    </MapDialog>
  );
}

const styles = StyleSheet.create({
  list: { flexShrink: 1 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  person: { flex: 1 },
  error: { alignItems: 'flex-start', gap: spacing.md },
  pressed: { opacity: 0.75 },
});
