import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { addUniversityDomain } from '../../services/adminUniversityService';
import { logError } from '../../services/monitoring';
import { colors } from '../../theme';
import { cleanDomain } from '../../utils/universityRequests';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Field from '../ui/Field';
import Sheet from '../ui/Sheet';

type Props = {
  visible: boolean;
  university: string;
  onAdded: () => void;
  onClose: () => void;
};

/** Aprobar otro dominio de correo para una universidad que ya existe. */
export default function AddDomainSheet({ visible, university, onAdded, onClose }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setText('');
    setError(undefined);
  }, [visible]);

  const add = async () => {
    if (saving) return;
    const domain = cleanDomain(text);
    if (!domain) {
      setError('Escribe un dominio, como alumnos.tu-uni.mx.');
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      const result = await addUniversityDomain(domain, university);
      if (result.status === 'ok') onAdded();
      else if (result.status === 'personal') setError(`${domain} es un correo personal. No se puede aprobar.`);
      else setError(`Ese dominio ya es de ${result.university}.`);
    } catch (e) {
      logError('Error al agregar el dominio', e);
      setError('No se guardó el cambio. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title={`Agregar dominio a ${university}`} onClose={() => !saving && onClose()} testID="add-domain-sheet">
      <Field
        label="Dominio"
        placeholder="alumnos.tu-uni.mx"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(undefined);
        }}
        error={error}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={add}
        style={[styles.input, !!error && styles.invalid]}
        testID="add-domain-input"
      />
      <AppText variant="detail" color={colors.textMuted}>
        Es lo que va después de la @. Se aprueba tal cual, sin sus subdominios.
      </AppText>
      <Button title="Agregar dominio" size="large" loading={saving} disabled={!text.trim()} onPress={add} testID="add-domain-save" />
      <Button title="Cancelar" variant="secondary" disabled={saving} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { backgroundColor: colors.background, borderColor: colors.background },
  invalid: { borderColor: colors.pink },
});
