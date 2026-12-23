import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { HousingListing } from '../../services/housingService';
import { spacing } from '../../theme';
import { formatAvailability, formatPrice, LISTING_KIND_LABELS, type MatchLevel } from '../../utils/housing';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Card, { Perforation } from '../ui/Card';
import Photo from '../ui/Photo';
import InfoTag from './InfoTag';
import MatchLevelBadge from './MatchLevelBadge';

const BUTTONS = { room: 'Ver cuarto', whole_place: 'Ver depa', seeking: 'Ver más' } as const;

type Props = { listing: HousingListing; level?: MatchLevel; onPress: () => void };

/** Un anuncio en la lista. */
export default function RoomieCard({ listing, level, onPress }: Props) {
  const { kind, zone } = listing;
  const cover = listing.photos[0];
  const price = formatPrice(kind, listing.priceMxn);
  const name = listing.owner?.name ?? 'Usuario';
  const tone = cover?.url ? 'glass' : 'neutral';
  const tags = (
    <View style={styles.tags}>
      <InfoTag label={LISTING_KIND_LABELS[kind]} tone={tone} />
      <InfoTag label={formatAvailability(listing.availableFrom)} tone={tone} />
    </View>
  );

  return (
    <Card testID={`roomie-card-${listing.id}`}>
      {/* El botón de abajo abre lo mismo: el lector de pantalla solo anuncia ese. */}
      <Pressable accessible={false} onPress={onPress}>
        {cover?.url ? (
          <Photo source={{ uri: cover.url, cacheKey: cover.path }} shade rounded="none" style={styles.photo}>
            <View style={styles.overPhoto}>
              {tags}
              <View>
                <AppText variant="title">{price}</AppText>
                <AppText variant="detail" numberOfLines={2}>{zone}</AppText>
              </View>
            </View>
          </Photo>
        ) : (
          <View style={styles.plain}>
            {tags}
            <View style={styles.person}>
              <Avatar name={name} photo={listing.owner?.photoUrl} size={64} />
              <View style={styles.grow}>
                {kind === 'seeking' && (
                  <AppText variant="headline" numberOfLines={2}>{`${name} busca cuarto`}</AppText>
                )}
                <AppText variant={kind === 'seeking' ? 'body' : 'title'}>{price}</AppText>
                <AppText variant="detail" numberOfLines={2}>{zone}</AppText>
              </View>
            </View>
          </View>
        )}
      </Pressable>
      <Perforation />
      <View style={styles.footer}>
        <View style={styles.grow}>
          {level ? (
            <MatchLevelBadge level={level} />
          ) : (
            kind === 'whole_place' && <AppText variant="label">Todo el depa para ti</AppText>
          )}
        </View>
        <Button
          title={BUTTONS[kind]}
          accessibilityLabel={`${BUTTONS[kind]}: ${price}, ${zone}`}
          onPress={onPress}
          testID={`roomie-open-${listing.id}`}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  photo: { minHeight: 264 },
  overPhoto: { flex: 1, minHeight: 264, justifyContent: 'space-between', gap: spacing.xl, padding: spacing.lg },
  plain: { gap: spacing.lg, padding: spacing.lg },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  grow: { flex: 1 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
});
