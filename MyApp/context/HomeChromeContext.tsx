import React, { type ComponentRef, createContext, useContext, useMemo, useState } from 'react';
import type { View } from 'react-native';

type HomeChrome = {
  /** Lo que se ve borroso a través del vidrio. Es null hasta que Inicio se monta. */
  target: React.RefObject<ComponentRef<typeof View> | null> | null;
  setTarget: (target: React.RefObject<ComponentRef<typeof View> | null> | null) => void;
  /** Ya se empezó a bajar: el encabezado guarda la fecha. */
  scrolled: boolean;
  setScrolled: (scrolled: boolean) => void;
};

const HomeChromeContext = createContext<HomeChrome>({
  target: null,
  setTarget: () => {},
  scrolled: false,
  setScrolled: () => {},
});

/** Une a Inicio con su encabezado y su barra, que flotan encima y viven fuera de la pantalla. */
export function HomeChromeProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<HomeChrome['target']>(null);
  const [scrolled, setScrolled] = useState(false);
  const value = useMemo(() => ({ target, setTarget, scrolled, setScrolled }), [target, scrolled]);
  return <HomeChromeContext.Provider value={value}>{children}</HomeChromeContext.Provider>;
}

export const useHomeChrome = () => useContext(HomeChromeContext);
