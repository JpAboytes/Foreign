import React, { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { useFocusEffect, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useHomeChromeActions } from '../../../context/HomeChromeContext';
import { useUser } from '../../../context/UserContext';
import MaxWidthContainer from '../../../components/MaxWidthContainer';
import ErrorState from '../../../components/common/ErrorState';
import FeedSection from '../../../components/feed/FeedSection';
import HomeHero, { EmptyHero, HERO_OVERLAP } from '../../../components/feed/HomeHero';
import InviteCard from '../../../components/feed/InviteCard';
import PostcardStack from '../../../components/feed/PostcardStack';
import { usePillTabBarHeight } from '../../../components/navigation/PillTabBar';
import TodayPlans from '../../../components/plans/TodayPlans';
import RaiteCard from '../../../components/raites/RaiteCard';
import SuggestionRow from '../../../components/suggestions/SuggestionRow';
import CardListSkeleton from '../../../components/ui/CardListSkeleton';
import TextLink from '../../../components/ui/TextLink';
import { useHometownRaite } from '../../../hooks/useHometownRaite';
import { usePosts } from '../../../hooks/usePosts';
import { useSuggestions } from '../../../hooks/useSuggestions';
import { useTodayPlans } from '../../../hooks/useTodayPlans';
import type { Post } from '../../../services/postService';
import type { Plan } from '../../../services/planService';
import type { RaiteTrip } from '../../../services/raiteTripService';
import { colors, radius } from '../../../theme';
import { plansEnabled, raitesEnabled } from '../../../utils/features';
import { DayOfPosts, groupByDay, suggestionTitle } from '../../../utils/itinerary';
import { formatOrigin } from '../../../utils/profileOptions';

type Section =
  | { kind: 'day'; key: string; title: string; day: DayOfPosts }
  | { kind: 'raite'; key: string; title: string; trip: RaiteTrip }
  | { kind: 'plans'; key: string; title: string; plans: Plan[] }
  | { kind: 'suggestion' | 'profile'; key: string; title: string };

export default function FeedScreen() {
  const router = useRouter();
  const { setTarget, setScrolled } = useHomeChromeActions();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = usePillTabBarHeight();
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const scrollY = useSharedValue(0);
  const { user, userProfile, loading: loadingUser, refreshProfile } = useUser();
  const [retryingProfile, setRetryingProfile] = useState(false);
  const { posts, refreshing, loading, error, fetchPosts, reload, refreshPosts } = usePosts(userProfile);
  const { suggestions, requests, refresh: refreshSuggestions, add } = useSuggestions();
  const suggestion = suggestions[0];
  // null si no hay raite, si falta verificar el correo o si raites está apagado.
  const hometownRaite = useHometownRaite(
    user?.is_anonymous ? null : user?.id,
    formatOrigin(userProfile ?? {}),
    raitesEnabled()
  );
  // null si Planes está apagado o todavía no se sabe. El perfil dice de qué campus.
  const { plans: todayPlans, refresh: refreshPlans } = useTodayPlans(
    user?.is_anonymous ? null : user?.id,
    userProfile?.campusId ?? null,
    plansEnabled() && !!userProfile
  );
  const needsCampus = !!userProfile && !userProfile.campusId;
  const needsState = !!userProfile && !userProfile.originState;

  // Al volver pudo mandar una postal, borrar la suya o bloquear a alguien.
  useFocusEffect(
    useCallback(() => {
      fetchPosts();
    }, [fetchPosts])
  );

  // Al llegar el perfil se piden solas las postales.
  const retryProfile = async () => {
    setRetryingProfile(true);
    await refreshProfile();
    setRetryingProfile(false);
  };

  // El vidrio del encabezado y de la barra necesita saber qué tiene detrás, ya montado.
  useEffect(() => {
    setTarget(blurTarget);
    return () => setTarget(null);
  }, [setTarget]);

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  useAnimatedReaction(
    () => scrollY.value > HIDE_DATE_AT,
    (scrolled, before) => {
      if (scrolled !== before) scheduleOnRN(setScrolled, scrolled);
    }
  );

  const refreshAll = () => {
    refreshPosts();
    refreshSuggestions();
    void refreshPlans();
  };

  const days = useMemo(() => groupByDay(posts), [posts]);
  const latest = days.at(0);
  const sections = useMemo<Section[]>(() => {
    return [
      ...(todayPlans
        ? [{ kind: 'plans', key: 'plans', title: todayPlans.length ? 'Planes de hoy' : 'Hoy no hay planes', plans: todayPlans } as const]
        : []),
      ...(hometownRaite ? [{ kind: 'raite', key: 'raite', title: 'Hay raite a tu tierra', trip: hometownRaite } as const] : []),
      ...(suggestion ? [{ kind: 'suggestion', key: 'suggestion', title: suggestionTitle(suggestion) } as const] : []),
      ...(needsCampus || needsState ? [{ kind: 'profile', key: 'profile', title: 'Completa tu perfil' } as const] : []),
      ...days.slice(1).map((day): Section => ({ kind: 'day', key: day.key, title: day.title, day })),
    ];
  }, [days, todayPlans, hometownRaite, suggestion, needsCampus, needsState]);

  const openPost = (post: Post, reply: boolean) =>
    router.push({ pathname: '/extra/post', params: { id: post.id, ...(reply && { reply: '1' }) } });

  const renderContent = (section: Section) => {
    switch (section.kind) {
      case 'day':
        return <PostcardStack posts={section.day.posts} currentUserId={user?.id ?? ''} onOpen={openPost} />;
      case 'plans':
        return <TodayPlans plans={section.plans} userId={user?.id} reload={refreshPlans} />;
      case 'raite':
        return (
          <RaiteCard
            trip={section.trip}
            testID="home-raite-card"
            onPress={() => router.push({ pathname: '/extra/raiteDetail', params: { raiteId: section.trip.id } })}
          />
        );
      case 'suggestion':
        return (
          <View>
            <SuggestionRow
              suggestion={suggestion}
              status={requests[suggestion.id]}
              onPress={() => router.push(`/extra/friendProfile?uid=${suggestion.id}`)}
              onAdd={() => add(suggestion.id)}
            />
            <TextLink
              testID="suggestions-see-all"
              title="Ver más foráneos como tú"
              onPress={() => router.push('/extra/suggestions')}
            />
          </View>
        );
      case 'profile':
        return (
          <InviteCard
            testID="feed-complete-profile"
            highlighted
            message={
              needsCampus
                ? 'Elige tu campus y te mostramos sus postales y su gente.'
                : 'Dinos de dónde vienes y te presentamos a más gente.'
            }
            actionLabel={needsCampus ? 'Elegir mi campus' : 'Elegir mi estado'}
            onPress={() => router.push('/extra/completeProfile')}
          />
        );
    }
  };

  const belowHeader = { paddingTop: headerHeight };

  const renderScreen = () => {
    // Sin perfil no se sabe de quién son las postales: sin este aviso se quedaba cargando para siempre.
    if (user && !userProfile && !loadingUser && !retryingProfile) {
      return (
        <View style={[styles.error, belowHeader]} testID="feed-profile-error">
          <ErrorState message="No pudimos cargar tu perfil." onRetry={retryProfile} />
        </View>
      );
    }
    if (loading) {
      return (
        <View style={belowHeader}>
          <CardListSkeleton testID="feed-loading" label="Cargando postales" height={420} count={2} />
        </View>
      );
    }
    if (error && posts.length === 0) {
      return (
        <View style={[styles.error, belowHeader]} testID="feed-error">
          <ErrorState message={error} onRetry={reload} />
        </View>
      );
    }
    return (
      <Animated.FlatList
        testID="feed-list"
        data={sections}
        keyExtractor={(section) => section.key}
        extraData={requests}
        renderItem={({ item }) => <FeedSection title={item.title}>{renderContent(item)}</FeedSection>}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {latest ? (
              <HomeHero
                scrollY={scrollY}
                title={latest.title}
                posts={latest.posts}
                currentUserId={user?.id ?? ''}
                onOpen={openPost}
              />
            ) : (
              <EmptyHero scrollY={scrollY} onPress={() => router.push('/extra/createPost')} />
            )}
            <View style={styles.sheetTop} />
          </>
        }
        // Con fondo: detrás sigue la portada, que se atrasa al bajar.
        ListFooterComponent={<View style={[styles.footer, { height: tabBarHeight }]} />}
        // Cada bloque trae fotos grandes: con pocas montadas la lista no se traba.
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.primary} progressViewOffset={headerHeight} />}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <BlurTargetView ref={blurTarget} style={styles.target}>
        <MaxWidthContainer style={styles.container}>{renderScreen()}</MaxWidthContainer>
      </BlurTargetView>
    </View>
  );
}

/** Con cuánto desplazamiento el encabezado guarda la fecha. */
const HIDE_DATE_AT = 60;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  target: { flex: 1, backgroundColor: colors.background },
  error: { flex: 1 },
  // `MaxWidthContainer` solo trae margen en web: se quita para que la lista mida lo mismo en todos lados.
  container: { paddingHorizontal: 0 },
  /** Esquinas de la hoja que sube encima de la portada. */
  sheetTop: {
    height: HERO_OVERLAP,
    marginTop: -HERO_OVERLAP,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.background,
  },
  footer: { backgroundColor: colors.background },
});
