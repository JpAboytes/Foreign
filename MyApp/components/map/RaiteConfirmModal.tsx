import React from 'react';
import MapDialog from './MapDialog';

type Props = {
  visible: boolean;
  hasPlace: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function RaiteConfirmModal({ visible, hasPlace, onCancel, onConfirm }: Props) {
  return (
    <MapDialog
      visible={visible && hasPlace}
      title="¿Vas para allá?"
      message="Vas a pedir raite al punto que tocaste en el mapa."
      cancel={{ label: 'Cancelar', onPress: onCancel }}
      confirm={{ label: 'Elegir amigos', onPress: onConfirm }}
    />
  );
}
