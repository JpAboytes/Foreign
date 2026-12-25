import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCampus } from '../../hooks/useCampus';
import { campusLabel } from '../../services/campusService';
import type { UserProfile } from '../../services/userService';
import { colors, photoShade, radius, spacing, touchTarget } from '../../theme';
import { capitalize, formatOrigin } from '../../utils/profileOptions';
import Avatar from '../common/Avatar';
import AppText from '../ui/AppText';
import Photo from '../ui/Photo';
import RouteLine from '../ui/RouteLine';

type Props = {
  profile: UserProfile;
  /** Foto de la postal más reciente. */
  photo?: string;
  /** Tocar la foto de perfil para cambiarla; solo en el propio. */
  onChangePhoto?: () => void;
  /** Insignias, entre el nombre y la ruta. */
  badges?: React.ReactNode;
};

const HEIGHT = 440;
const AVATAR = 76;

/** Portada del perfil: última postal (o vino si no hay), nombre, gustos y ruta de su tierra a su campus. */
export default function ProfileCover({ profile, photo, onChangePhoto, badges }: Props) {
  const { top } = useSafeAreaInsets();
  const campus = useCampus(profile.campusId);
  const [textHeight, setTextHeight] = useState(0);

  const origin = formatOrigin(profile);
  const state = profile.originState || profile.origin;
  const school = campus ? campusLabel(campus) : profile.university;
  const interests = (profile.interests ?? []).join(', ');

  const avatar = <Avatar name={profile.name || 'Foreign'} photo={profile.photo} size={AVATAR} />;

  const content = (
    <View style={styles.content} onLayout={(event) => setTextHeight(event.nativeEvent.layout.height)}>
      <View style={styles.person}>
        {onChangePhoto ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto de perfil"
            onPress={onChangePhoto}
            style={({ pressed }) => pressed && styles.pressed}
          >
            {avatar}
            <View style={styles.camera}>
              <Ionicons name="camera" size={16} color={colors.onLight} />
            </View>
          </Pressable>
        ) : (
          avatar
        )}
        <View style={styles.names}>
          <AppText variant="title" accessibilityRole="header">{profile.name || 'Usuario sin nombre'}</AppText>
          {!!interests && <AppText variant="detail">{capitalize(interests)}</AppText>}
        </View>
      </View>
      {badges}
      {state && school ? (
        <RouteLine from={state} fromLabel={origin} to={campus?.city ?? school} toLabel={school} />
      ) : (
        (origin || school) && (
          <View style={styles.place}>
            <Ionicons name={school ? 'school-outline' : 'location-outline'} size={18} color={colors.primary} />
            <AppText variant="detail" style={styles.names}>{school || `De ${origin}`}</AppText>
          </View>
        )
      )}
    </View>
  );

  if (!photo) {
    return <View style={[styles.cover, styles.plain, { paddingTop: top + touchTarget + spacing.xxl }]}>{content}</View>;
  }

  // El degradado solo garantiza contraste de `textFrom` hacia abajo: con letra grande la portada crece.
  const height = Math.max(HEIGHT, Math.ceil(textHeight / (1 - photoShade.textFrom / 100)));
  return (
    <Photo source={photo} alt={`Última foto de ${profile.name}`} shade rounded="none" style={[styles.cover, { height }]}>
      {content}
    </Photo>
  );
}

const styles = StyleSheet.create({
  cover: { justifyContent: 'flex-end' },
  plain: {
    backgroundColor: colors.wine,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  content: { gap: spacing.xl, padding: spacing.xl },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  names: { flex: 1, gap: spacing.xs },
  camera: {
    position: 'absolute',
    right: -spacing.xs,
    bottom: -spacing.xs,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  place: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.75 },
});
