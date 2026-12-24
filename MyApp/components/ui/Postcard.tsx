import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ImageSource } from 'expo-image';
import { colors, radius, spacing } from '../../theme';
import AppText from './AppText';
import Avatar from '../common/Avatar';
import Photo from './Photo';
import Stamp from './Stamp';

type Props = {
  image: ImageSource | string | number;
  /** Texto, o el campo para escribirlo. */
  text?: React.ReactNode;
  author: { name: string; photo?: string; detail?: string };
  stamp: { title: string; detail?: string };
  photoHeight?: number;
  /** Grados de giro. Quien la usa pasa 0 si el teléfono pide reducir movimiento. */
  tilt?: number;
  /** Límite de renglones del texto; sin él se muestra completo. */
  numberOfLines?: number;
  /** Botón u otra acción junto al autor. */
  action?: React.ReactNode;
  /** Tocar la postal. El lector de pantalla usa `action`, que debe hacer lo mismo. */
  onPress?: () => void;
  /** Va encima de la foto, abajo a la izquierda. */
  photoAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Una publicación como postal: foto con sello, texto y remitente sobre papel claro. */
export default function Postcard({
  image, text, author, stamp, photoHeight = 300, tilt = 0, numberOfLines, action, onPress, photoAction, style,
}: Props) {
  const paper = [styles.paper, tilt !== 0 && { transform: [{ rotate: `${tilt}deg` }] }, style];
  const content = (
    <>
      <Photo source={image} alt={`Foto de ${author.name}`} style={{ height: photoHeight }}>
        <View style={styles.stamp}>
          <Stamp title={stamp.title} detail={stamp.detail} />
        </View>
        {photoAction && <View style={styles.photoAction}>{photoAction}</View>}
      </Photo>
      <View style={styles.back}>
        {typeof text === 'string' && text ? (
          <AppText variant="headline" color={colors.onLight} numberOfLines={numberOfLines}>
            {text}
          </AppText>
        ) : (
          text
        )}
        <View style={styles.sender}>
          <View style={styles.author}>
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
          </View>
          {action}
        </View>
      </View>
    </>
  );

  // Sin `onPress` va en View: un Pressable apagado le avisa al lector que todo lo de adentro está apagado.
  return onPress ? (
    <Pressable accessible={false} onPress={onPress} style={paper}>
      {content}
    </Pressable>
  ) : (
    <View style={paper}>{content}</View>
  );
}

const styles = StyleSheet.create({
  paper: { padding: spacing.sm, borderRadius: radius.card, backgroundColor: colors.paper },
  stamp: { position: 'absolute', top: spacing.md, right: spacing.md },
  photoAction: { position: 'absolute', bottom: spacing.md, left: spacing.md },
  back: { gap: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm },
  // Si el nombre y el botón no caben juntos, el botón baja.
  sender: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  author: { flexGrow: 1, flexShrink: 1, flexBasis: 128, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  names: { flex: 1 },
});
