import React from 'react';
import { Redirect } from 'expo-router';
import { plansEnabled } from '../../utils/features';

/** Con Planes apagado, sus pantallas tampoco se abren por un enlace directo. */
export const whenPlansEnabled = (Screen: React.ComponentType): React.ComponentType =>
  plansEnabled() ? Screen : () => <Redirect href="/(drawer)/(tabs)/feed" />;
