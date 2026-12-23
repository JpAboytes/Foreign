import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { HousingListing } from '../../services/housingService';
import { colors, radius, spacing } from '../../theme';
import {
  describeListingState,
  formatPrice,
  isListingAvailable,
  LISTING_KIND_LABELS,
  listingActions,
  type ListingAction,
} from '../../utils/housing';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Photo from '../ui/Photo';
import InfoTag from './InfoTag';

const ACTION_LABELS: Record<ListingAction, string> = {
  renew: 'Renovar',
  republish: 'Volver a publicar',
  edit: 'Editar',
  pause: 'Pausar',
  activate: 'Activar',
  take: 'Ya se ocupó',
  delete: 'Borrar',
};

const MAIN_ACTIONS: ListingAction[] = ['renew', 'republish', 'activate'];

type Props = { listing: HousingListing; busy: boolean; onAction: (action: ListingAction) => void };

/** Un anuncio propio con su estado y lo que se puede hacer con él. */
export default function MyListingCard({ listing, busy, onAction }: Props) {
  const cover = listing.photos[0];
  const actions = listingActions(listing);
  const title = `${LISTING_KIND_LABELS[listing.kind]} en ${listing.zone}`;
  const tone = listing.isHidden ? 'bad' : actions[0] === 'renew' ? 'warning' : isListingAvailable(listing) ? 'good' : 'neutral';

  return (
    <View style={styles.card} testID={`my-listing-${listing.id}`}>
      <View style={styles.summary}>
        {cover?.url && <Photo source={{ uri: cover.url, cacheKey: cover.path }} style={styles.photo} />}
        <View style={styles.texts}>
          <AppText variant="label">{title}</AppText>
          <AppText variant="detail" color={colors.textMuted}>
            {formatPrice(listing.kind, listing.priceMxn)}
          </AppText>
          <InfoTag label={describeListingState(listing)} tone={tone} />
        </View>
      </View>
      {listing.isHidden && (
        <AppText variant="detail" color={colors.textMuted}>
          Un admin la está revisando. Nadie más puede verla mientras tanto.
        </AppText>
      )}
      <View style={styles.actions}>
        {actions.map((action) => {
          const label = action === 'take' && listing.kind === 'seeking' ? 'Ya encontré' : ACTION_LABELS[action];
          return (
            <Button
              key={action}
              title={label}
              accessibilityLabel={`${label}: ${title}`}
              variant={MAIN_ACTIONS.includes(action) ? 'primary' : 'secondary'}
              disabled={busy}
              onPress={() => onAction(action)}
              style={styles.action}
              testID={`my-listing-${action}-${listing.id}`}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
  summary: { flexDirection: 'row', gap: spacing.md },
  photo: { width: 104, height: 104 },
  texts: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 130 },
});
