import React from 'react';
import TextLink from '../ui/TextLink';
import MapDialog from './MapDialog';

type Props = {
  visible: boolean;
  friendName: string | null;
  onReject: () => void;
  onAccept: () => void;
  onViewRoute: () => void;
  accepting: boolean;
};

export default function RaiteAlertModal({ visible, friendName, onReject, onAccept, onViewRoute, accepting }: Props) {
  return (
    <MapDialog
      visible={visible}
      title="Te piden raite"
      message={friendName !== null ? `${friendName} necesita un raite.` : undefined}
      cancel={{ label: 'Rechazar', onPress: onReject, disabled: accepting }}
      confirm={{ label: 'Aceptar', onPress: onAccept, loading: accepting }}
      // Atrás no contesta la solicitud: la deja a la vista en el mapa.
      onRequestClose={() => !accepting && onViewRoute()}
    >
      <TextLink title="Ver la ruta" disabled={accepting} onPress={onViewRoute} />
    </MapDialog>
  );
}
