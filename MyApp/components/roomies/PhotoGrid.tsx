import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DraftPhoto } from '../../services/housingService';
import { colors, radius, spacing } from '../../theme';
import { MAX_LISTING_PHOTOS } from '../../utils/housing';
import AppText from '../ui/AppText';
import IconButton from '../ui/IconButton';
import Photo from '../ui/Photo';

/** Foto del formulario; `url` es el enlace temporal de una ya guardada. */
export type FormPhoto = DraftPhoto & { url?: string };

export const photoKey = (photo: DraftPhoto): string => ('path' in photo ? photo.path : photo.uri);

type Props = {
  photos: FormPhoto[];
  /** Las que no se pudieron subir. */
  failedKeys: string[];
  onAdd: () => void;
  onRemove: (key: string) => void;
};

export default function PhotoGrid({ photos, failedKeys, onAdd, onRemove }: Props) {
  return (
    <View style={styles.group}>
      <AppText variant="label" accessibilityRole="header">
        {`Fotos (${photos.length} de ${MAX_LISTING_PHOTOS})`}
      </AppText>
      <View style={styles.grid}>
        {photos.map((photo, i) => {
          const key = photoKey(photo);
          const failed = failedKeys.includes(key);
          return (
            <Photo
              key={key}
              source={'path' in photo ? { uri: photo.url, cacheKey: photo.path } : { uri: photo.uri }}
              alt={`Foto ${i + 1}${failed ? ', no se subió' : ''}`}
              style={[styles.cell, failed && styles.failed]}
            >
              <IconButton
                icon="close"
                variant="glass"
                accessibilityLabel={`Quitar foto ${i + 1}`}
                onPress={() => onRemove(key)}
                style={styles.remove}
                testID={`photo-remove-${i}`}
              />
            </Photo>
          );
        })}
        {photos.length < MAX_LISTING_PHOTOS && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar foto"
            testID="photo-add"
            onPress={onAdd}
            style={({ pressed }) => [styles.cell, styles.add, pressed && styles.pressed]}
          >
            <Ionicons name="camera-outline" size={24} color={colors.text} />
            <AppText variant="caption">Agregar</AppText>
          </Pressable>
        )}
      </View>
      <AppText variant="caption" color={colors.textMuted}>
        Que no se vea el número de la casa ni tus documentos.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: { width: 104, height: 104 },
  failed: { borderWidth: 2, borderColor: colors.pink },
  remove: { position: 'absolute', top: 0, right: 0 },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.photo,
    backgroundColor: colors.surfaceRaised,
  },
  pressed: { opacity: 0.75 },
});
