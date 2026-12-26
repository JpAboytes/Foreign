import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { colors } from '../../theme';
import { REJECT_MAX_LENGTH, REJECT_REASONS, rejectText, type RejectReason, type RequestGroup } from '../../utils/universityRequests';
import Button from '../ui/Button';
import ChoiceGroup from '../ui/ChoiceGroup';
import Field from '../ui/Field';
import Sheet from '../ui/Sheet';

type Props = {
  /** null con la hoja cerrada. */
  group: RequestGroup | null;
  saving: boolean;
  onReject: (reason: string) => void;
  onClose: () => void;
};

/** Motivo del rechazo. Propone un texto que se puede editar: es lo que lee quien la pidió. */
export default function RejectRequestSheet({ group, saving, onReject, onClose }: Props) {
  // Se sigue dibujando mientras la hoja baja.
  const [shown, setShown] = useState<RequestGroup | null>(null);
  const [reason, setReason] = useState<RejectReason>('not_found');
  const [text, setText] = useState('');

  useEffect(() => {
    if (!group) return;
    setShown(group);
    setReason('not_found');
    setText(rejectText('not_found', group));
  }, [group]);

  const count = shown?.requests.length ?? 1;

  return (
    <Sheet
      visible={!!group}
      title={count === 1 ? 'Rechazar solicitud' : `Rechazar ${count} solicitudes`}
      onClose={() => !saving && onClose()}
      testID="reject-sheet"
    >
      <ChoiceGroup
        label="Motivo"
        options={REJECT_REASONS}
        isSelected={(value) => value === reason}
        onPress={(value) => {
          if (!shown || value === reason) return;
          setReason(value);
          setText(rejectText(value, shown));
        }}
        raised
        testID="reject-reason"
      />
      <Field
        label="Lo que leerán"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={REJECT_MAX_LENGTH}
        hint={
          count === 1
            ? 'La persona verá este texto. Podrá pedirla otra vez.'
            : `Las ${count} personas verán este texto. Podrán pedir otra vez.`
        }
        style={styles.input}
        testID="reject-text"
      />
      <Button
        title={count === 1 ? 'Rechazar solicitud' : 'Rechazar solicitudes'}
        variant="danger"
        size="large"
        loading={saving}
        disabled={!text.trim()}
        onPress={() => onReject(text.trim())}
        testID="reject-confirm"
      />
      <Button title="Cancelar" variant="secondary" disabled={saving} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { backgroundColor: colors.background },
});
