import React, { useEffect, useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { AppState, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaxWidthContainer from '../../components/MaxWidthContainer';
import EmptyState from '../../components/common/EmptyState';
import ScreenHeader from '../../components/navigation/ScreenHeader';
import AppText from '../../components/ui/AppText';
import Button from '../../components/ui/Button';
import CardListSkeleton from '../../components/ui/CardListSkeleton';
import IconButton from '../../components/ui/IconButton';
import Postcard from '../../components/ui/Postcard';
import { useUser } from '../../context/UserContext';
import { pickImageFromLibrary } from '../../services/imageService';
import { logError } from '../../services/monitoring';
import { createPost } from '../../services/postService';
import { colors, radius, spacing, type } from '../../theme';
import { ObjectionableContentError } from '../../utils/contentFilter';
import { formatOrigin } from '../../utils/profileOptions';

/** Tope de la columna `posts.caption`. */
const CAPTION_MAX = 2000;

/** Primero la foto; después la postal se ve como va a quedar mientras se escribe. */
export default function CreatePostScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { bottom } = useSafeAreaInsets();
  const { user, userProfile } = useUser();
  const [permission, requestPermission, readPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [cameraReady, setCameraReady] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const camera = useRef<CameraView>(null);
  const taking = useRef(false);
  // Postal que no se pudo confirmar. Mandarla otra vez igual reusa su id: si se cortó la red, pudo haber llegado.
  const attempt = useRef<{ id: string; photo: string; caption: string } | null>(null);

  // Al volver de los ajustes del teléfono puede que ya haya permiso.
  const denied = permission?.granted === false;
  useEffect(() => {
    if (!denied) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readPermission();
    });
    return () => subscription.remove();
  }, [denied, readPermission]);

  const takePhoto = async () => {
    if (taking.current) return;
    taking.current = true;
    try {
      const taken = await camera.current?.takePictureAsync({ quality: 0.7 });
      if (taken) setPhoto(taken.uri);
    } catch (error) {
      logError('Error al tomar la foto', error);
      Alert.alert('Error', 'No pudimos tomar la foto. Intenta de nuevo.');
    } finally {
      taking.current = false;
    }
  };

  const pickPhoto = async () => {
    try {
      const picked = await pickImageFromLibrary();
      if (picked) setPhoto(picked);
    } catch {
      Alert.alert('Error', 'No pudimos abrir tus fotos. Intenta de nuevo.');
    }
  };

  // La foto se sube al mandar: si algo falla, la foto y el texto siguen aquí.
  const send = async () => {
    if (!user || !photo || sending) return;
    setSending(true);
    try {
      const text = caption.trim();
      if (attempt.current?.photo !== photo || attempt.current.caption !== text) {
        attempt.current = { id: Crypto.randomUUID(), photo, caption: text };
      }
      await createPost({ id: attempt.current.id, image: photo, caption: text, userId: user.id }, photo);
      attempt.current = null;
      // Si ya salió de aquí, no hay que cerrarle otra pantalla: al volver la encuentra lista para otra postal.
      if (!navigation.isFocused()) {
        setSending(false);
        setPhoto(null);
        setCaption('');
        return;
      }
      if (router.canGoBack()) router.back();
      else router.replace('/feed');
    } catch (error) {
      setSending(false);
      if (error instanceof ObjectionableContentError) {
        Alert.alert('Contenido no permitido', error.message);
        return;
      }
      logError('Error al mandar la postal', error);
      Alert.alert(
        'No se pudo mandar tu postal',
        navigation.isFocused()
          ? 'Tu foto y tu texto siguen aquí. Revisa tu conexión e inténtalo de nuevo.'
          : 'Revisa tu conexión y vuelve a mandarla.'
      );
    }
  };

  const gallery = (
    <Button testID="create-post-gallery" title="Elegir de mis fotos" icon="images-outline" variant="secondary" onPress={pickPhoto} />
  );

  const renderCamera = () => {
    if (!permission) return <CardListSkeleton label="Preparando la cámara" height={480} count={1} />;
    if (!permission.granted) {
      return (
        <View style={[styles.permission, { paddingBottom: bottom + spacing.xl }]}>
          <EmptyState icon="camera-outline" message="Toma una foto de donde andas o elige una que ya tengas." />
          <Button
            testID="create-post-grant-permission"
            title={permission.canAskAgain ? 'Usar la cámara' : 'Permitir la cámara en Ajustes'}
            icon="camera-outline"
            onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
          />
          {gallery}
        </View>
      );
    }
    return (
      <View style={[styles.camera, { paddingBottom: bottom + spacing.lg }]}>
        <View style={styles.viewfinder}>
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={facing}
            onCameraReady={() => setCameraReady(true)}
          />
        </View>
        <View style={styles.controls}>
          <View style={styles.side}>
            <IconButton testID="create-post-gallery" icon="images-outline" accessibilityLabel="Elegir de mis fotos" onPress={pickPhoto} />
          </View>
          <IconButton
            testID="create-post-capture"
            icon="camera"
            variant="light"
            size={SHUTTER}
            accessibilityLabel="Tomar foto"
            disabled={!cameraReady}
            onPress={takePhoto}
          />
          <View style={styles.side}>
            <IconButton
              icon="camera-reverse-outline"
              accessibilityLabel="Cambiar cámara"
              onPress={() => setFacing((now) => (now === 'back' ? 'front' : 'back'))}
            />
          </View>
        </View>
      </View>
    );
  };

  const renderPostcard = (image: string) => {
    const origin = formatOrigin(userProfile ?? {});
    return (
      <>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Postcard
            image={image}
            author={{
              name: userProfile?.name || 'Tú',
              photo: userProfile?.photo || undefined,
              detail: origin && `De ${origin}`,
            }}
            photoAction={
              <Button
                title="Cambiar foto"
                variant="dark"
                disabled={sending}
                onPress={() => {
                  setCameraReady(false);
                  setPhoto(null);
                }}
              />
            }
            text={
              <TextInput
                testID="create-post-caption"
                accessibilityLabel="Texto de tu postal"
                placeholder="Escribe algo en tu postal"
                placeholderTextColor={colors.paperMuted}
                value={caption}
                onChangeText={setCaption}
                editable={!sending}
                multiline
                maxLength={CAPTION_MAX}
                style={styles.caption}
              />
            }
          />
          <AppText variant="caption" color={colors.textMuted} style={styles.centered}>
            La verán quienes tengan cuenta en Foreign.
          </AppText>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: bottom + spacing.md }]}>
          <Button testID="create-post-submit" title="Mandar postal" size="large" loading={sending} onPress={send} />
        </View>
      </>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={-bottom}
    >
      <MaxWidthContainer>
        <ScreenHeader title="Nueva postal" onBack={() => (router.canGoBack() ? router.back() : router.replace('/feed'))} />
        {photo ? renderPostcard(photo) : renderCamera()}
      </MaxWidthContainer>
    </KeyboardAvoidingView>
  );
}

const SHUTTER = 72;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  permission: { flex: 1, justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  camera: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  viewfinder: { flex: 1, overflow: 'hidden', borderRadius: radius.card, backgroundColor: colors.surface },
  controls: { flexDirection: 'row', alignItems: 'center' },
  side: { flex: 1, alignItems: 'center' },
  content: { gap: spacing.lg, padding: spacing.lg },
  // Con lineHeight, iOS recorta el texto de un TextInput.
  caption: { ...type.headline, lineHeight: undefined, minHeight: 56, padding: 0, color: colors.onLight, textAlignVertical: 'top' },
  centered: { textAlign: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
