import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  StyleSheet,
  ScrollView,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import ImagePicker from './ImagePicker';
import CampusPicker, { CampusValue } from '../profile/CampusPicker';
import OriginStatePicker from '../profile/OriginStatePicker';
import InterestChips from '../profile/InterestChips';
import { UserProfile } from '../../services/userService';
import { TERMS_URL, PRIVACY_URL } from '../../services/auth';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';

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
      alert('Introduce un correo electrónico válido');
      return;
    }
    
    if (password.length < 6) {
      alert('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    
    if (password !== confirmPassword) {
      alert('Las contraseñas no coinciden');
      return;
    }
    
    if (!name.trim()) {
      alert('Por favor introduce tu nombre');
      return;
    }
    
    if (!campus.university) {
      alert('Por favor elige tu campus o escribe tu universidad');
      return;
    }
    
    if (!acceptedTerms) {
      alert('Debes aceptar los Términos y Condiciones para crear tu cuenta');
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
    <ScrollView contentContainerStyle={styles.formContent}>
      <View style={styles.inputContainer}>
        <Ionicons name="person-outline" size={20} color="#888" style={styles.inputIcon} />
        <TextInput
          testID="signup-name"
          style={styles.input}
          placeholder="Nombre completo"
          placeholderTextColor="#888"
          value={name}
          onChangeText={setName}
          maxLength={PROFILE_NAME_MAX_LENGTH}
        />
      </View>
      
      <OriginStatePicker testID="signup-origin" value={originState} onChange={setOriginState} />
      <CampusPicker testID="signup-university" value={campus} onChange={setCampus} />

      <ImagePicker
        imageUri={profileImageUri}
        onImageSelected={setProfileImageUri}
        title="Foto de perfil:"
      />
      
      <Text style={styles.interestsLabel}>¿Qué te gusta?</Text>
      <InterestChips testIDPrefix="signup-interest" selected={selectedInterests} onChange={setSelectedInterests} />

      <View style={styles.inputContainer}>
        <Ionicons name="mail-outline" size={20} color="#888" style={styles.inputIcon} />
        <TextInput
          testID="signup-email"
          style={styles.input}
          placeholder="Correo electrónico"
          placeholderTextColor="#888"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </View>
      
      <View style={styles.inputContainer}>
        <Ionicons name="lock-closed-outline" size={20} color="#888" style={styles.inputIcon} />
        <TextInput
          testID="signup-password"
          style={styles.input}
          placeholder="Contraseña"
          placeholderTextColor="#888"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
      </View>
      
      <View style={styles.inputContainer}>
        <Ionicons name="checkmark-circle-outline" size={20} color="#888" style={styles.inputIcon} />
        <TextInput
          testID="signup-confirm-password"
          style={styles.input}
          placeholder="Confirmar contraseña"
          placeholderTextColor="#888"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
      </View>

      <View style={styles.termsRow}>
        <TouchableOpacity
          testID="signup-terms-checkbox"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptedTerms }}
          accessibilityLabel="Acepto los Términos y Condiciones"
          onPress={() => setAcceptedTerms(prev => !prev)}
          hitSlop={8}
        >
          <Ionicons
            name={acceptedTerms ? 'checkbox' : 'square-outline'}
            size={24}
            color={acceptedTerms ? '#bb86fc' : '#888'}
          />
        </TouchableOpacity>
        <Text style={styles.termsText}>
          Acepto los{' '}
          <Text style={styles.termsLink} onPress={() => Linking.openURL(TERMS_URL)}>
            Términos y Condiciones
          </Text>
          {' '}y la{' '}
          <Text style={styles.termsLink} onPress={() => Linking.openURL(PRIVACY_URL)}>
            Política de Privacidad
          </Text>
          , incluida la política de cero tolerancia a contenido abusivo.
        </Text>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#bb86fc" style={styles.loader} />
      ) : (
        <>
          <TouchableOpacity accessibilityRole="button" testID="signup-submit" style={styles.primaryButton} onPress={handleSignup}>
            <Text style={styles.buttonText}>Crear Cuenta</Text>
          </TouchableOpacity>
          
          {googleEnabled && (
            <TouchableOpacity accessibilityRole="button" style={styles.googleButton} onPress={onGoogleSignup}>
              <Ionicons name="logo-google" size={20} color="#fff" style={styles.buttonIcon} />
              <Text style={styles.buttonText}>Registrarse con Google</Text>
            </TouchableOpacity>
          )}

          {appleEnabled && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={8}
              style={styles.appleButton}
              onPress={onAppleSignup}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  appleButton: {
    width: '100%',
    height: 48,
    marginTop: 12,
  },
  formContent: {
    padding: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 16,
    backgroundColor: '#2a2a2a',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    height: 48,
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  interestsLabel: {
    color: '#fff',
    fontSize: 16,
    marginBottom: 10,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  termsText: {
    flex: 1,
    color: '#ccc',
    fontSize: 14,
    marginLeft: 10,
  },
  termsLink: {
    color: '#bb86fc',
    textDecorationLine: 'underline',
  },
  loader: {
    marginVertical: 20,
  },
  primaryButton: {
    backgroundColor: '#bb86fc',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  googleButton: {
    backgroundColor: '#4285F4',
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  buttonIcon: {
    marginRight: 10,
  },
});