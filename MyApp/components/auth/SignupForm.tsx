import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Alert } from '../../utils/alerts';
import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import ImagePicker from './ImagePicker';
import CampusPicker, { CampusValue } from '../profile/CampusPicker';
import OriginStatePicker from '../profile/OriginStatePicker';
import InterestChips from '../profile/InterestChips';
import { UserProfile } from '../../services/userService';
import { TERMS_URL, PRIVACY_URL } from '../../services/auth';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';
import { colors, spacing, touchTarget } from '../../theme';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Field from '../ui/Field';

interface SignupFormProps {
  onSignup: (email: string, password: string, profileData: Partial<UserProfile>, acceptedTerms: boolean) => Promise<void>;
  onGoogleSignup: () => void;
  onAppleSignup: () => Promise<void>;
  isLoading: boolean;
  googleEnabled: boolean;
  appleEnabled: boolean;
}

export default function SignupForm({
  onSignup,
  onGoogleSignup,
  onAppleSignup,
  isLoading,
  googleEnabled,
  appleEnabled
}: SignupFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [originState, setOriginState] = useState('');
  const [campus, setCampus] = useState<CampusValue>({ campusId: null, university: '' });
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [profileImageUri, setProfileImageUri] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  
  const handleSignup = async () => {
    // Validaciones
    if (!email.includes('@')) {
      Alert.alert('Introduce un correo válido');
      return;
    }
    
    if (password.length < 6) {
      Alert.alert('Contraseña muy corta', 'Debe tener al menos 6 caracteres.');
      return;
    }
    
    if (password !== confirmPassword) {
      Alert.alert('Las contraseñas no coinciden');
      return;
    }
    
    if (!name.trim()) {
      Alert.alert('Escribe tu nombre');
      return;
    }
    
    if (!campus.university) {
      Alert.alert('Elige tu campus o escribe tu universidad');
      return;
    }
    
    if (!acceptedTerms) {
      Alert.alert('Falta aceptar los términos', 'Acepta los Términos y Condiciones para crear tu cuenta.');
      return;
    }

    // Crear objeto de perfil
    const profileData: Partial<UserProfile> = {
      name,
      originState: originState || undefined,
      campusId: campus.campusId,
      university: campus.university,
      interests: selectedInterests,
      photo: profileImageUri || undefined
    };
    
    // Llamar a la función de registro
    await onSignup(email, password, profileData, acceptedTerms);
  };
  
  return (
    <View style={styles.form}>
      <Field
        testID="signup-name"
        label="Nombre completo"
        value={name}
        onChangeText={setName}
        maxLength={PROFILE_NAME_MAX_LENGTH}
        autoComplete="name"
      />
      <OriginStatePicker testID="signup-origin" value={originState} onChange={setOriginState} />
      <CampusPicker testID="signup-university" value={campus} onChange={setCampus} />
      <ImagePicker imageUri={profileImageUri} onImageSelected={setProfileImageUri} title="Foto de perfil" />
      <View style={styles.group}>
        <AppText variant="label">¿Qué te gusta?</AppText>
        <InterestChips testIDPrefix="signup-interest" selected={selectedInterests} onChange={setSelectedInterests} />
      </View>
      <Field
        testID="signup-email"
        label="Correo electrónico"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field
        testID="signup-password"
        label="Contraseña"
        hint="Al menos 6 caracteres."
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
      />
      <Field
        testID="signup-confirm-password"
        label="Confirmar contraseña"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry
      />

      <View style={styles.terms}>
        <Pressable
          testID="signup-terms-checkbox"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptedTerms }}
          accessibilityLabel="Acepto los Términos y Condiciones"
          onPress={() => setAcceptedTerms(prev => !prev)}
          style={styles.checkbox}
        >
          <Ionicons
            name={acceptedTerms ? 'checkbox' : 'square-outline'}
            size={26}
            color={acceptedTerms ? colors.primary : colors.textMuted}
          />
        </Pressable>
        <AppText variant="detail" color={colors.textMuted} style={styles.termsText}>
          Acepto los{' '}
          <AppText
            variant="label"
            color={colors.primary}
            accessibilityRole="link"
            style={styles.legalLink}
            onPress={() => Linking.openURL(TERMS_URL)}
          >
            Términos y Condiciones
          </AppText>
          {' '}y la{' '}
          <AppText
            variant="label"
            color={colors.primary}
            accessibilityRole="link"
            style={styles.legalLink}
            onPress={() => Linking.openURL(PRIVACY_URL)}
          >
            Política de Privacidad
          </AppText>
          , incluida la política de cero tolerancia a contenido abusivo.
        </AppText>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <Button testID="signup-submit" title="Crear cuenta" size="large" onPress={handleSignup} />
          {appleEnabled && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={BUTTON_HEIGHT / 2}
              style={styles.apple}
              onPress={onAppleSignup}
            />
          )}
          {googleEnabled && (
            <Button
              title="Registrarme con Google"
              variant="secondary"
              size="large"
              icon="logo-google"
              onPress={onGoogleSignup}
            />
          )}
        </>
      )}
    </View>
  );
}

const BUTTON_HEIGHT = 56;

const styles = StyleSheet.create({
  form: { gap: spacing.lg, padding: spacing.lg },
  group: { gap: spacing.sm },
  terms: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  checkbox: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  termsText: { flex: 1 },
  legalLink: { textDecorationLine: 'underline' },
  loader: { marginVertical: spacing.lg },
  apple: { alignSelf: 'stretch', height: BUTTON_HEIGHT },
});
