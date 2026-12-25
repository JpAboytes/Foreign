import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { Ionicons } from '@expo/vector-icons';
import { pickImageFromLibrary } from '../../services/imageService';
import type { DraftPhoto } from '../../services/privatePhotoService';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';
import Photo from '../ui/Photo';

/** `url` es el enlace temporal de una ya guardada. */
export type PlanFormPhoto = DraftPhoto & { url?: string };

type Props = {
  photo: PlanFormPhoto | null;
  onChange: (photo: PlanFormPhoto | null) => void;
};

/** Foto opcional del plan. Tocarla la cambia. */
export default function PlanPhotoField({ photo, onChange }: Props) {
  const pick = async () => {
    try {
      const uri = await pickImageFromLibrary({ allowsEditing: false });
      if (uri) onChange({ uri });
    } catch {
      Alert.alert('No pudimos abrir tus fotos', 'Puedes publicar sin foto y agregarla después.');
    }
  };

  return (
    <View style={styles.group}>
      <AppText variant="label">Foto (opcional)</AppText>
      {photo ? (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto del plan"
            onPress={pick}
            style={({ pressed }) => pressed && styles.pressed}
            testID="plan-form-photo-change"
          >
            <Photo
              source={'path' in photo ? { uri: photo.url, cacheKey: photo.path } : { uri: photo.uri }}
              style={styles.photo}
            />
          </Pressable>
          <IconButton
            icon="close"
            variant="glass"
            accessibilityLabel="Quitar foto"
            onPress={() => onChange(null)}
            style={styles.remove}
            testID="plan-form-photo-remove"
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar foto del plan"
          onPress={pick}
          style={({ pressed }) => [styles.photo, styles.add, pressed && styles.pressed]}
          testID="plan-form-photo-add"
        >
          <Ionicons name="camera-outline" size={24} color={colors.text} />
          <AppText variant="label">Agregar foto</AppText>
        </Pressable>
      )}
      <AppText variant="caption" color={colors.textMuted}>
        {photo ? 'La ven las mismas personas que el plan.' : 'Sin foto sale un dibujo de la categoría.'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  photo: { height: 160 },
  remove: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.75 },
});
