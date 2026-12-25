import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImageService from '../../services/imageService';
import { colors, radius, spacing } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';

interface ImagePickerProps {
  imageUri: string | null;
  onImageSelected: (uri: string | null) => void;
  title?: string;
}

export default function ImagePicker({ 
  imageUri, 
  onImageSelected,
  title = 'Imagen'
}: ImagePickerProps) {
  
  const handleSelectImage = async () => {
    try {
      const uri = await ImageService.pickImageFromLibrary({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8
      });
      
      if (uri) {
        onImageSelected(uri);
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo seleccionar la imagen');
    }
  };
  
  return (
    <View style={styles.container}>
      <AppText variant="label">{title}</AppText>
      <View style={styles.row}>
        <View style={styles.preview}>
          {imageUri ? (
            <Image
              cachePolicy="memory-disk"
              transition={200}
              source={{ uri: imageUri }}
              style={StyleSheet.absoluteFill}
              accessibilityLabel="Tu foto elegida"
            />
          ) : (
            <Ionicons name="person-outline" size={32} color={colors.textMuted} />
          )}
        </View>
        <Button
          title={imageUri ? 'Cambiar foto' : 'Elegir foto'}
          variant="secondary"
          icon="camera-outline"
          onPress={handleSelectImage}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  preview: {
    width: 88,
    height: 88,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
});
