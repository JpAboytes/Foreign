import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ImageSource } from 'expo-image';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';
import Avatar from '../common/Avatar';
import Photo from './Photo';
import Stamp from './Stamp';

type Props = {
  image: ImageSource | string | number;
  text?: string;
  author: { name: string; photo?: string; detail?: string };
  stamp: { title: string; detail?: string };
  photoHeight?: number;
  /** Grados de giro. Quien la usa pasa 0 si el teléfono pide reducir movimiento. */
  tilt?: number;
  /** Límite de renglones del texto; sin él se muestra completo. */
  numberOfLines?: number;
  /** Botón u otra acción junto al autor. */
  action?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Una publicación como postal: foto con sello, texto y remitente sobre papel claro. */
export default function Postcard({
  image, text, author, stamp, photoHeight = 300, tilt = 0, numberOfLines, action, style,
}: Props) {
  return (
    <View style={[styles.paper, tilt !== 0 && { transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <Photo source={image} alt={`Foto de ${author.name}`} style={{ height: photoHeight }}>
        <View style={styles.stamp}>
          <Stamp title={stamp.title} detail={stamp.detail} />
        </View>
      </Photo>
      <View style={styles.back}>
        {!!text && (
          <AppText variant="headline" color={colors.onLight} numberOfLines={numberOfLines}>
            {text}
          </AppText>
        )}
        <View style={styles.sender}>
          <Avatar name={author.name} photo={author.photo} size={40} />
          <View style={styles.names}>
            <AppText variant="label" color={colors.onLight} numberOfLines={2}>
              {author.name}
            </AppText>
            {!!author.detail && (
              <AppText variant="caption" color={colors.paperMuted} numberOfLines={2}>
                {author.detail}
              </AppText>
            )}
          </View>
          {action}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { padding: spacing.sm, borderRadius: radius.card, backgroundColor: colors.paper },
  stamp: { position: 'absolute', top: spacing.md, right: spacing.md },
  back: { gap: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm },
  sender: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  names: { flex: 1 },
});
