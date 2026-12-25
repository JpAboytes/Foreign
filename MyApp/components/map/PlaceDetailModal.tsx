import React from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MapLocation } from '../../services/mapService';
import { colors, radius, spacing } from '../../theme';
import { averageRating, placeCategory } from '../../utils/places';
import FullScreenModal from '../common/FullScreenModal';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Person from '../ui/Person';
import Photo from '../ui/Photo';
import Tag from '../ui/Tag';

interface Props {
  visible: boolean;
  place: MapLocation | null;
  isOwn: boolean;
  onClose: () => void;
  onViewAuthor: () => void;
  onReport: () => void;
}

const PHOTO_MAX = 520;

export default function PlaceDetailModal({ visible, place, isOwn, onClose, onViewAuthor, onReport }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!place) return null;

  const average = averageRating(place.rating);
  const count = `${place.rating.length} ${place.rating.length === 1 ? 'calificación' : 'calificaciones'}`;
  const images = place.imageUrls ?? [];
  // Con varias fotos se asoma la siguiente, para que se note que hay más.
  const photoWidth = Math.min(width - spacing.lg * 2 - (images.length > 1 ? spacing.xxl : 0), PHOTO_MAX);
  const { author } = place;

  return (
    <FullScreenModal testID="place-detail" visible={visible} title="Lugar" onClose={onClose}>
      <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: insets.bottom + spacing.xl }]}>
        {images.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={photoWidth + spacing.md}
            contentContainerStyle={styles.photos}
          >
            {images.map((uri, index) => (
              <Photo
                key={uri}
                source={uri}
                rounded="card"
                alt={`Foto ${index + 1} de ${place.title}`}
                style={{ width: photoWidth, height: photoWidth }}
              />
            ))}
          </ScrollView>
        )}

        <View style={styles.content}>
          <AppText variant="display" accessibilityRole="header">{place.title}</AppText>
          {average === null ? (
            <AppText variant="detail" color={colors.textMuted}>Sin calificaciones</AppText>
          ) : (
            <View style={styles.rating} accessible accessibilityLabel={`${average.toFixed(1)} de 5, ${count}`}>
              <Ionicons name="star" size={20} color={colors.star} />
              <AppText variant="headline">{average.toFixed(1)}</AppText>
              <AppText variant="detail" color={colors.textMuted}>{count}</AppText>
            </View>
          )}
          <View style={styles.tags}>
            <Tag label={placeCategory(place.type).label} />
            <Tag label={place.visibility === 'friends' ? 'Solo amigos' : 'Visible para la comunidad'} />
          </View>
          <AppText testID="place-detail-description" color={place.description ? colors.text : colors.textMuted}>
            {place.description || 'Sin descripción'}
          </AppText>

          {!isOwn && (
            <>
              {author && (
                <Pressable
                  testID="place-detail-author"
                  accessibilityRole="button"
                  accessibilityLabel={`Ver el perfil de ${author.name}`}
                  style={({ pressed }) => [styles.author, pressed && styles.pressed]}
                  onPress={onViewAuthor}
                >
                  <Person
                    name={author.name}
                    photo={author.photo}
                    detail={author.university ? `Lo recomienda · ${author.university}` : 'Lo recomienda'}
                    style={styles.person}
                  />
                  <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
                </Pressable>
              )}
              <Button
                testID="place-detail-report"
                title="Reportar lugar"
                icon="flag-outline"
                variant="secondary"
                size="large"
                onPress={onReport}
              />
            </>
          )}
        </View>
      </ScrollView>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  screen: { gap: spacing.xl, paddingTop: spacing.sm },
  photos: { gap: spacing.md, paddingHorizontal: spacing.lg },
  content: { gap: spacing.lg, paddingHorizontal: spacing.xl },
  rating: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  person: { flex: 1 },
  pressed: { opacity: 0.75 },
});
