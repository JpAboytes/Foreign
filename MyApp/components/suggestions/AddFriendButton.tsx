import React from 'react';
import type { RequestStatus } from '../../hooks/useSuggestions';
import Button from '../ui/Button';

interface Props {
  name: string;
  status?: RequestStatus;
  onPress: () => void;
  testID?: string;
}

export default function AddFriendButton({ name, status, onPress, testID }: Props) {
  const sent = status === 'sent';
  return (
    <Button
      testID={testID}
      title={sent ? 'Enviada' : 'Agregar'}
      accessibilityLabel={sent ? `Solicitud enviada a ${name}` : `Agregar a ${name}`}
      variant={sent ? 'secondary' : 'primary'}
      loading={status === 'sending'}
      disabled={sent}
      onPress={onPress}
    />
  );
}
