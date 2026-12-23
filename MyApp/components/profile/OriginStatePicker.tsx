import React from 'react';
import SearchSelect from '../common/SearchSelect';
import { ORIGIN_STATES } from '../../utils/profileOptions';

const OPTIONS = ORIGIN_STATES.map((state) => ({ key: state, title: state }));

interface Props {
  value: string;
  onChange: (state: string) => void;
  testID?: string;
}

/** Estado de origen: los 32 estados o «Extranjero». */
export default function OriginStatePicker({ value, onChange, testID = 'origin-state-picker' }: Props) {
  return (
    <SearchSelect
      testID={testID}
      label="¿De dónde eres?"
      placeholder="Elige tu estado"
      title="¿De dónde eres?"
      searchPlaceholder="Buscar estado"
      icon="location-outline"
      options={OPTIONS}
      selectedKey={value || undefined}
      onSelect={onChange}
    />
  );
}
