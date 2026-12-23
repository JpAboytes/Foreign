import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '../common/Avatar';
import FullScreenModal from '../common/FullScreenModal';
import type { MapLocation } from '../../services/mapService';
import { averageRating, placeCategory } from '../../utils/places';

interface Props {
  visible: boolean;
  place: MapLocation | null;
  isOwn: boolean;
  onClose: () => void;
  onViewAuthor: () => void;
  onReport: () => void;
}

export default function PlaceDetailModal({ visible, place, isOwn, onClose, onViewAuthor, onReport }: Props) {
  const insets = useSafeAreaInsets();
  if (!place) return null;

  const average = averageRating(place.rating);
  const count = place.rating.length;
  const images = place.imageUrls ?? [];

  return (
    <FullScreenModal testID="place-detail" visible={visible} title="Detalle" onClose={onClose}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
        {images.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
            {images.map((uri, index) => (
              <Image
                key={uri}
                cachePolicy="memory-disk"
                transition={200}
                source={{ uri }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel={`Foto ${index + 1} de ${place.title}`}
              />
            ))}
          </ScrollView>
        )}

        <View style={styles.content}>
          <Text style={styles.title} accessibilityRole="header">{place.title}</Text>
          {average === null ? (
            <Text style={styles.muted}>Sin calificaciones</Text>
          ) : (
            <View style={styles.rating} accessible accessibilityLabel={`${average.toFixed(1)} de 5, ${count} ${count === 1 ? 'calificación' : 'calificaciones'}`}>
              <Ionicons name="star" size={18} color="#FFD700" />
              <Text style={styles.average}>{average.toFixed(1)}</Text>
              <Text style={styles.muted}>{count} {count === 1 ? 'calificación' : 'calificaciones'}</Text>
            </View>
          )}
          <Text style={styles.muted}>
            {placeCategory(place.type).label} · {place.visibility === 'friends' ? 'Solo amigos' : 'Visible para la comunidad'}
          </Text>
          <Text testID="place-detail-description" style={[styles.description, !place.description && styles.muted]}>
            {place.description || 'Sin descripción'}
          </Text>

          {!isOwn && (
            <>
              {place.author && (
                <View style={styles.author}>
                  <Avatar name={place.author.name} photo={place.author.photo} size={48} />
                  <View style={styles.authorText}>
                    <Text style={styles.authorName} numberOfLines={1}>{place.author.name}</Text>
                    {!!place.author.university && (
                      <Text style={styles.muted} numberOfLines={1}>{place.author.university}</Text>
                    )}
                  </View>
                  <TouchableOpacity
                    testID="place-detail-author"
                    accessibilityRole="button"
                    accessibilityLabel={`Ver el perfil de ${place.author.name}`}
                    style={styles.link}
                    onPress={onViewAuthor}
                  >
                    <Text style={styles.linkText}>Ver perfil</Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity
                testID="place-detail-report"
                accessibilityRole="button"
                style={styles.report}
                onPress={onReport}
              >
                <Ionicons name="flag-outline" size={18} color="#ddd" />
                <Text style={styles.reportText}>Reportar lugar</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  photos: { gap: 10, paddingHorizontal: 20, paddingTop: 20 },
  photo: { width: 300, height: 200, borderRadius: 14 },
  content: { padding: 20, gap: 10 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  average: { color: '#fff', fontSize: 16, fontWeight: '700' },
  muted: { color: '#aaa', fontSize: 14 },
  description: { color: '#eee', fontSize: 16, lineHeight: 23, marginVertical: 6 },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e1e1e',
    borderRadius: 14,
    padding: 14,
  },
  authorText: { flex: 1, marginHorizontal: 12 },
  authorName: { color: '#fff', fontSize: 16, fontWeight: '700' },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: '#bb86fc', fontSize: 15, fontWeight: '700' },
  report: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#555',
    borderRadius: 10,
  },
  reportText: { color: '#ddd', fontSize: 15, fontWeight: '700', marginLeft: 8 },
});
