import React, { type ComponentRef, createContext, useContext, useMemo, useState } from 'react';
import type { View } from 'react-native';

type Target = React.RefObject<ComponentRef<typeof View> | null> | null;

type HomeChrome = {
  /** Lo que se ve borroso a través del vidrio. Es null hasta que Inicio se monta. */
  target: Target;
  /** Ya se empezó a bajar: el encabezado guarda la fecha. */
  scrolled: boolean;
};

type HomeChromeActions = {
  setTarget: (target: Target) => void;
  setScrolled: (scrolled: boolean) => void;
};

const HomeChromeContext = createContext<HomeChrome>({ target: null, scrolled: false });
// Aparte para que Inicio, que solo avisa, no se vuelva a dibujar cada vez que cambia el estado.
const HomeChromeActionsContext = createContext<HomeChromeActions>({ setTarget: () => {}, setScrolled: () => {} });

/** Une a Inicio con su encabezado y su barra, que flotan encima y viven fuera de la pantalla. */
export function HomeChromeProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<Target>(null);
  const [scrolled, setScrolled] = useState(false);
  const value = useMemo(() => ({ target, scrolled }), [target, scrolled]);
  const actions = useMemo(() => ({ setTarget, setScrolled }), []);
  return (
    <HomeChromeActionsContext.Provider value={actions}>
      <HomeChromeContext.Provider value={value}>{children}</HomeChromeContext.Provider>
    </HomeChromeActionsContext.Provider>
  );
}

export const useHomeChrome = () => useContext(HomeChromeContext);
export const useHomeChromeActions = () => useContext(HomeChromeActionsContext);
