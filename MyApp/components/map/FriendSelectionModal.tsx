import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { MapFriend } from '../../hooks/useMapData';
import { colors, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Person from '../ui/Person';
import MapDialog from './MapDialog';

type Props = {
  visible: boolean;
  friends: MapFriend[];
  selectedFriends: string[];
  onToggle: (friendId: string) => void;
  onCancel: () => void;
  onSend: () => void;
};

export default function FriendSelectionModal({ visible, friends, selectedFriends, onToggle, onCancel, onSend }: Props) {
  return (
    <MapDialog
      visible={visible}
      title="¿A quién le pides raite?"
      cancel={{ label: friends.length ? 'Cancelar' : 'Cerrar', onPress: onCancel }}
      confirm={friends.length ? { label: 'Pedir raite', disabled: selectedFriends.length === 0, onPress: onSend } : undefined}
    >
      {friends.length === 0 ? (
        <AppText color={colors.textMuted}>
          Todavía no tienes amigos en Foreign. Agrega a alguien para poder pedirle raite.
        </AppText>
      ) : (
        <ScrollView style={styles.list}>
          {friends.map((friend) => {
            const checked = selectedFriends.includes(friend.id);
            return (
              <Pressable
                key={friend.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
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
      )}
    </MapDialog>
  );
}

const styles = StyleSheet.create({
  list: { flexShrink: 1 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  person: { flex: 1 },
  pressed: { opacity: 0.75 },
});
