import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing, touchTarget } from '../../theme';
import Person from '../ui/Person';

type Props = {
  author: { name: string; photo?: string };
  time: string;
  /** Abre el perfil; sin él, la fila no se toca. */
  onPress?: () => void;
  /** Acciones a la derecha, p. ej. reportar y bloquear. */
  children?: React.ReactNode;
};

/** Quién escribió algo en el foro y hace cuánto. */
export default function AuthorRow({ author, time, onPress, children }: Props) {
  const person = <Person name={author.name} photo={author.photo} detail={time} size={40} />;
  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${author.name}, ${time}. Ver perfil`}
          onPress={onPress}
          style={({ pressed }) => [styles.author, pressed && styles.pressed]}
        >
          {person}
        </Pressable>
      ) : (
        <View style={styles.author}>{person}</View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { flex: 1, minHeight: touchTarget, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
