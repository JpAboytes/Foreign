import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity,
  ScrollView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CampusPicker, { CampusValue } from './CampusPicker';
import OriginStatePicker from './OriginStatePicker';
import InterestChips from './InterestChips';
import { UserProfile } from '../../services/userService';
import { PROFILE_NAME_MAX_LENGTH } from '../../utils/profileLimits';

interface ProfileEditFormProps {
  profile: UserProfile;
  onSave: (updates: Partial<UserProfile>) => void;
  onCancel: () => void;
}

export default function ProfileEditForm({ 
  profile, 
  onSave, 
  onCancel 
}: ProfileEditFormProps) {
  const [name, setName] = useState(profile.name || '');
  const [campus, setCampus] = useState<CampusValue>({
    campusId: profile.campusId ?? null,
    university: profile.university || '',
  });
  const [originState, setOriginState] = useState(profile.originState || '');
  const [origin, setOrigin] = useState(profile.origin || '');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(
    profile.interests || []
  );
  
  const handleSave = () => {
    if (!name.trim()) {
      alert('Por favor introduce tu nombre');
      return;
    }
    
    onSave({
      name: name.trim(),
      campusId: campus.campusId,
      university: campus.university,
      originState,
      origin: origin.trim(),
      interests: selectedInterests
    });
  };
  
  return (
    <ScrollView style={styles.container}>
      <Text style={styles.sectionTitle}>Información personal</Text>
      
      <View style={styles.inputContainer}>
        <Text style={styles.label}>Nombre completo</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          maxLength={PROFILE_NAME_MAX_LENGTH}
          placeholder="Tu nombre"
          placeholderTextColor="#888"
        />
      </View>
      
      <CampusPicker testID="edit-profile-campus" value={campus} onChange={setCampus} />
      <OriginStatePicker testID="edit-profile-state" value={originState} onChange={setOriginState} />

      <View style={styles.inputContainer}>
        <Text style={styles.label}>Ciudad de origen (opcional)</Text>
        <TextInput
          style={styles.input}
          value={origin}
          onChangeText={setOrigin}
          placeholder="Ej. Hermosillo"
          placeholderTextColor="#aaa"
        />
      </View>
      
      <Text style={styles.sectionTitle}>¿Qué te gusta?</Text>
      <InterestChips testIDPrefix="edit-profile-interest" selected={selectedInterests} onChange={setSelectedInterests} />
      
      <View style={styles.buttonsContainer}>
        <TouchableOpacity accessibilityRole="button" 
          style={[styles.button, styles.cancelButton]} 
          onPress={onCancel}
        >
          <Text style={styles.buttonText}>Cancelar</Text>
        </TouchableOpacity>
        
        <TouchableOpacity accessibilityRole="button" 
          style={[styles.button, styles.saveButton]} 
          onPress={handleSave}
        >
          <Text style={styles.buttonText}>Guardar</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1e1e1e',
    padding: 16,
    borderRadius: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#bb86fc',
    marginTop: 16,
    marginBottom: 12,
  },
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    color: '#fff',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#2a2a2a',
    padding: 12,
    borderRadius: 8,
    color: '#fff',
    fontSize: 16,
  },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 40,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  cancelButton: {
    backgroundColor: '#333',
  },
  saveButton: {
    backgroundColor: '#bb86fc',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});