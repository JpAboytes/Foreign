import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Post } from '../../services/postService';
import { colors, gradients, radius, spacing, textShade, touchTarget } from '../../theme';
import { formatOrigin } from '../../utils/profileOptions';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Photo from '../ui/Photo';

/** Parte del alto de la pantalla que ocupa la portada: abajo se asoma lo que sigue. */
const SCREEN_SHARE = 0.68;
/** Cuánto se atrasa la portada al bajar, para que lo demás suba encima de ella. */
const LAG = 0.4;
/** Cuánto se atrasa cada foto al pasar de lado. */
const SIDE_LAG = 0.3;
/** La hoja de abajo tapa este tanto de la portada con sus esquinas redondas. */
export const HERO_OVERLAP = radius.card;

type HeroProps = {
  /** Desplazamiento de la lista que la contiene. */
  scrollY: SharedValue<number>;
  /** «Hoy, 2 postales» */
  title: string;
  posts: Post[];
  currentUserId: string;
  onOpen: (post: Post, reply: boolean) => void;
};

/** Portada de Inicio: las postales del día más reciente, a todo el ancho y de lado. */
export default function HomeHero({ scrollY, title, posts, currentUserId, onOpen }: HeroProps) {
  const list = useRef<FlatList<Post>>(null);
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth);
  const [page, setPage] = useState(0);
  const [height, onTextLayout] = useHeroHeight();
  const x = useSharedValue(0);
  const current = Math.min(page, posts.length - 1);
  const count = posts.length;

  const onScroll = useAnimatedScrollHandler((event) => {
    x.value = event.contentOffset.x / width;
  });
  // Solo al cambiar de postal: avisar en cada cuadro regresaba el punto al empezar a deslizar.
  useAnimatedReaction(
    () => Math.max(0, Math.round(x.value)),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setPage, now);
    }
  );

  const goTo = useCallback((index: number, animated: boolean) => {
    list.current?.scrollToOffset({ offset: index * width, animated });
    setPage(index);
  }, [width]);

  // Si llega una más nueva, o cambia el ancho, se empieza por la primera.
  const newest = posts[0].id;
  useEffect(() => goTo(0, false), [newest, goTo]);

  const reduceMotion = useReducedMotion();

  return (
    <HeroFrame scrollY={scrollY} height={height} testID="home-hero" onWidth={setWidth}>
      <Animated.FlatList
        ref={list}
        horizontal
        pagingEnabled
        data={posts}
        extraData={`${width} ${height}`}
        keyExtractor={(post) => post.id}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        renderItem={({ item, index }) => {
          const own = item.userId === currentUserId;
          const name = item.user?.name ?? 'Usuario';
          const origin = formatOrigin(item.user ?? {});
          return (
            // El lector de pantalla usa el botón, que hace lo mismo.
            <Pressable accessible={false} onPress={() => onOpen(item, false)} style={[styles.slide, { width, height }]}>
              <SlidePhoto x={x} index={index} width={width} still={reduceMotion}>
                <Photo source={item.image} alt={`Foto de ${name}`} rounded="none" style={StyleSheet.absoluteFill} />
              </SlidePhoto>
              <View style={styles.text} onLayout={onTextLayout}>
                <AppText variant="label" accessibilityRole="header">{title}</AppText>
                {!!item.caption && <AppText variant="title" numberOfLines={3}>{item.caption}</AppText>}
                <View style={styles.sender}>
                  <View style={styles.author}>
                    <Avatar name={name} photo={item.user?.photo} size={40} />
                    <View style={styles.names}>
                      <AppText variant="label" numberOfLines={2}>{name}</AppText>
                      {!!origin && <AppText variant="caption" numberOfLines={2}>{`De ${origin}`}</AppText>}
                    </View>
                  </View>
                  <Button
                    testID={`post-${item.id}`}
                    title={own ? 'Ver' : 'Contestar'}
                    accessibilityLabel={own ? 'Ver tu postal' : `Contestar la postal de ${name}`}
                    variant="light"
                    onPress={() => onOpen(item, !own)}
                  />
                </View>
              </View>
            </Pressable>
          );
        }}
      />
      {count > 1 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={current < count - 1 ? 'Siguiente postal' : 'Volver a la primera postal'}
          accessibilityValue={{ text: `${current + 1} de ${count}` }}
          testID="home-hero-next"
          // A la primera se regresa de golpe, sin pasar por todas.
          onPress={() => goTo((current + 1) % count, !reduceMotion && current < count - 1)}
          style={({ pressed }) => [styles.pages, pressed && styles.pressed]}
        >
          {count > MAX_DOTS ? (
            <AppText variant="label">{`${current + 1} de ${count}`}</AppText>
          ) : (
            posts.map(({ id }, index) => <View key={id} style={[styles.dot, index === current && styles.dotActive]} />)
          )}
        </Pressable>
      )}
    </HeroFrame>
  );
}

/** Portada sin postales: invita a mandar la primera. */
export function EmptyHero({ scrollY, onPress }: { scrollY: SharedValue<number>; onPress: () => void }) {
  const [height, onTextLayout] = useHeroHeight();
  return (
    <HeroFrame scrollY={scrollY} height={height} testID="feed-empty">
      <Photo source={require('../../assets/images/raite-day.webp')} rounded="none" style={StyleSheet.absoluteFill} />
      <View style={[styles.text, styles.invite]} onLayout={onTextLayout}>
        <AppText variant="title" accessibilityRole="header">Manda la primera postal</AppText>
        <AppText>Todavía no hay postales. Una foto de donde andas y una línea bastan.</AppText>
        <Button title="Mandar postal" variant="light" onPress={onPress} />
      </View>
    </HeroFrame>
  );
}

/** El alto crece si el texto lo pide: con letra grande no debe llegar al encabezado. */
function useHeroHeight(): [number, (event: LayoutChangeEvent) => void] {
  const window = useWindowDimensions();
  const headerHeight = useHeaderHeight();
  const [textHeight, setTextHeight] = useState(0);
  const onTextLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    setTextHeight((tallest) => Math.max(tallest, height));
  }, []);
  return [Math.round(Math.max(window.height * SCREEN_SHARE, textHeight + headerHeight)), onTextLayout];
}

function HeroFrame({ scrollY, height, testID, onWidth, children }: {
  scrollY: SharedValue<number>;
  height: number;
  testID: string;
  onWidth?: (width: number) => void;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const animated = useAnimatedStyle(() => {
    const y = reduceMotion ? 0 : scrollY.value;
    // Al jalar hacia abajo la foto crece en vez de dejar un hueco arriba.
    return { transform: y < 0 ? [{ translateY: y / 2 }, { scale: 1 - y / height }] : [{ translateY: y * LAG }, { scale: 1 }] };
  });
  return (
    <Animated.View
      testID={testID}
      style={[styles.frame, { height }, animated]}
      onLayout={(event) => onWidth?.(event.nativeEvent.layout.width)}
    >
      {children}
      <View pointerEvents="none" style={styles.topShade} />
    </Animated.View>
  );
}

function SlidePhoto({ x, index, width, still, children }: {
  x: SharedValue<number>;
  index: number;
  width: number;
  still: boolean;
  children: React.ReactNode;
}) {
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: still ? 0 : (x.value - index) * width * SIDE_LAG }],
  }));
  return <Animated.View style={[StyleSheet.absoluteFill, animated]}>{children}</Animated.View>;
}

const MAX_DOTS = 8;
const DOT = 8;

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  /** Para que la hora y la batería se lean sobre un cielo claro. */
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, backgroundImage: gradients.statusShade },
  slide: { overflow: 'hidden', justifyContent: 'flex-end' },
  text: {
    gap: spacing.md,
    paddingTop: textShade.fade,
    paddingHorizontal: spacing.xl,
    paddingBottom: HERO_OVERLAP + touchTarget,
    backgroundImage: gradients.textShade,
  },
  invite: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'flex-start', paddingBottom: HERO_OVERLAP + spacing.xl },
  // Si el nombre y el botón no caben juntos, el botón baja.
  sender: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  author: { flexGrow: 1, flexShrink: 1, flexBasis: 128, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  names: { flex: 1 },
  pages: {
    position: 'absolute',
    bottom: HERO_OVERLAP,
    alignSelf: 'center',
    minWidth: touchTarget,
    height: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pressed: { opacity: 0.6 },
  dot: { width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: colors.text, opacity: 0.5 },
  dotActive: { width: DOT * 3, opacity: 1 },
});
