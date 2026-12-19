import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';

interface LoginFormProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onGoogleLogin: () => void;
  onAppleLogin: () => Promise<void>;
  isLoading: boolean;
  googleEnabled: boolean;
  appleEnabled: boolean;
  // Envía el correo de recuperación; si falta, no se muestra el enlace.
  onResetPassword?: (email: string) => Promise<void>;
}

export default function LoginForm({
  onLogin,
  onGoogleLogin,
  onAppleLogin,
  isLoading,
  googleEnabled,
  appleEnabled,
  onResetPassword,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleSendReset = async () => {
    const trimmed = email.trim();
    if (!trimmed.includes('@')) {
      Alert.alert('Correo inválido', 'Introduce un correo válido.');
      return;
    }
    if (!onResetPassword || resetSending) return;
    setResetSending(true);
    try {
      await onResetPassword(trimmed);
      setResetSent(true);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo enviar el enlace.');
    } finally {
      setResetSending(false);
    }
  };

  const closeReset = () => {
    setResetMode(false);
    setResetSent(false);
  };

  const handleLogin = () => {
    if (!email.includes('@') || password.length < 6) {
      alert('Introduce un correo válido y una contraseña de al menos 6 caracteres.');
      return;
    }
    
    onLogin(email, password);
  };
  
  if (resetMode) {
    return (
      <View style={styles.formContent} testID="login-reset-form">
        <Text style={styles.resetTitle} accessibilityRole="header">Restablecer contraseña</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={20} color="#888" style={styles.inputIcon} />
          <TextInput
            testID="login-reset-email"
            style={styles.input}
            placeholder="Correo electrónico"
            placeholderTextColor="#888"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            accessibilityLabel="Correo electrónico para restablecer la contraseña"
          />
        </View>
        {resetSent && (
          <Text style={styles.resetSuccess} accessibilityRole="alert" testID="login-reset-success">
            Si hay una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.
          </Text>
        )}
        {resetSending ? (
          <ActivityIndicator size="large" color="#bb86fc" style={styles.loader} />
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Enviar enlace"
            testID="login-reset-submit"
            style={styles.primaryButton}
            onPress={handleSendReset}
          >
            <Text style={styles.buttonText}>Enviar enlace</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Volver a iniciar sesión"
          testID="login-reset-back"
          onPress={closeReset}
          style={styles.linkButton}
        >
          <Text style={styles.linkText}>Volver a iniciar sesión</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.formContent}>
      <View style={styles.inputContainer}>
        <Ionicons name="mail-outline" size={20} color="#888" style={styles.inputIcon} />
        <TextInput
          testID="login-email"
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
          testID="login-password"
          style={styles.input}
          placeholder="Contraseña"
          placeholderTextColor="#888"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#bb86fc" style={styles.loader} />
      ) : (
        <>
          <TouchableOpacity accessibilityRole="button" testID="login-submit" style={styles.primaryButton} onPress={handleLogin}>
            <Text style={styles.buttonText}>Iniciar Sesión</Text>
          </TouchableOpacity>

          {onResetPassword && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="¿Olvidaste tu contraseña?"
              testID="login-forgot-password"
              onPress={() => setResetMode(true)}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
          )}

          {googleEnabled && (
            <TouchableOpacity accessibilityRole="button" style={styles.googleButton} onPress={onGoogleLogin}>
              <Ionicons name="logo-google" size={20} color="#fff" style={styles.buttonIcon} />
              <Text style={styles.buttonText}>Continuar con Google</Text>
            </TouchableOpacity>
          )}
          
          {appleEnabled && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={8}
              style={styles.appleButton}
              onPress={onAppleLogin}
            />
          )}
        </>
      )}
    </View>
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
  secondaryButton: {
    backgroundColor: '#333',
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 12,
  },
  linkText: {
    color: '#bb86fc',
    fontSize: 14,
  },
  resetTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
  },
  resetSuccess: {
    color: '#9ad29a',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  buttonIcon: {
    marginRight: 10,
  },
});