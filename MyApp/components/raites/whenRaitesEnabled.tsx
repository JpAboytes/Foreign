import React from 'react';
import { Redirect } from 'expo-router';
import { raitesEnabled } from '../../utils/features';

/** Con Raites apagado, sus pantallas tampoco se abren por un enlace directo. */
export const whenRaitesEnabled = (Screen: React.ComponentType): React.ComponentType =>
  raitesEnabled() ? Screen : () => <Redirect href="/(drawer)/(tabs)/feed" />;
