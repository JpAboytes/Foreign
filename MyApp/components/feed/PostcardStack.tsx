import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { Post } from '../../services/postService';
import { colors, radius, spacing } from '../../theme';
import { postStamp } from '../../utils/itinerary';
import { formatOrigin } from '../../utils/profileOptions';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import IconButton from '../ui/IconButton';
import Photo from '../ui/Photo';
import Postcard from '../ui/Postcard';
import SwipeArea from './SwipeArea';

type Props = {
  posts: Post[];
  currentUserId: string;
  onOpen: (post: Post, reply: boolean) => void;
};

/** Postales de un mismo día: la de arriba completa y la siguiente asomada detrás. */
export default function PostcardStack({ posts, currentUserId, onOpen }: Props) {
  const reduceMotion = useReducedMotion();
  // Se guarda cuál y no en qué lugar va: al actualizar pueden entrar o salir postales.
  const [currentId, setCurrentId] = useState<string>();
  const current = Math.max(0, posts.findIndex(({ id }) => id === currentId));
  const post = posts[current];
  const behind = posts[current + 1] ?? (current > 0 ? posts[0] : undefined);

  const own = post.userId === currentUserId;
  const name = post.user?.name ?? 'Usuario';
  const origin = formatOrigin(post.user ?? {});
  const next = current < posts.length - 1 ? () => setCurrentId(posts[current + 1].id) : undefined;
  const previous = current > 0 ? () => setCurrentId(posts[current - 1].id) : undefined;

  return (
    <View style={styles.stack}>
      <View>
        {behind && (
          <View style={[styles.behind, !reduceMotion && styles.behindTilt]}>
            <Photo source={behind.image} style={styles.behindPhoto} />
          </View>
        )}
        <SwipeArea key={post.id} onNext={next} onPrevious={previous}>
          <Postcard
            image={post.image}
            text={post.caption}
            numberOfLines={3}
            author={{ name, photo: post.user?.photo, detail: origin && `De ${origin}` }}
            stamp={postStamp(post)}
            tilt={reduceMotion ? 0 : TILT}
            onPress={() => onOpen(post, false)}
            action={
              <Button
                testID={`post-${post.id}`}
                title={own ? 'Ver' : 'Contestar'}
                accessibilityLabel={own ? 'Ver tu postal' : `Contestar la postal de ${name}`}
                variant="dark"
                onPress={() => onOpen(post, !own)}
              />
            }
          />
        </SwipeArea>
      </View>
      {posts.length > 1 && (
        <View style={styles.controls}>
          <IconButton
            icon="chevron-back"
            accessibilityLabel="Postal anterior"
            disabled={!previous}
            onPress={() => previous?.()}
          />
          <AppText variant="caption" color={colors.textMuted} accessibilityLiveRegion="polite">
            {`${current + 1} de ${posts.length}`}
          </AppText>
          <IconButton
            icon="chevron-forward"
            accessibilityLabel="Siguiente postal"
            disabled={!next}
            onPress={() => next?.()}
          />
        </View>
      )}
    </View>
  );
}

const TILT = -1.5;

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  behind: {
    ...StyleSheet.absoluteFill,
    padding: spacing.sm,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceRaised,
  },
  behindTilt: { transform: [{ rotate: '3deg' }] },
  behindPhoto: { flex: 1, opacity: 0.5 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
