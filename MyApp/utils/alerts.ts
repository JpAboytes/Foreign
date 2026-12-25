export type AlertButton = {
  text: string;
  /** `cancel` también responde al botón atrás de Android y a tocar afuera. */
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

export type AlertOptions = {
  /** Deja cerrar tocando afuera aunque no haya un botón de cancelar. */
  cancelable?: boolean;
  onDismiss?: () => void;
};

export type AppAlert = {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  options: AlertOptions;
};

const DEFAULT_BUTTONS: AlertButton[] = [{ text: 'Entendido' }];

let nextId = 1;
let queue: AppAlert[] = [];
const listeners = new Set<() => void>();

const update = (alerts: AppAlert[]) => {
  queue = alerts;
  listeners.forEach((listener) => listener());
};

/** Avisos con el diseño de Foreign. Se llama igual que `Alert` de React Native; los dibuja `AlertHost`, uno a la vez. */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options: AlertOptions = {}): void {
    update([...queue, { id: nextId++, title, message, buttons: buttons?.length ? buttons : DEFAULT_BUTTONS, options }]);
  },
};

export const subscribeToAlerts = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const currentAlert = (): AppAlert | null => queue[0] ?? null;

/** Cierra el aviso y corre su botón. Un segundo toque mientras se va no hace nada. */
export const pressAlertButton = (alert: AppAlert, button: AlertButton): void => {
  if (currentAlert() !== alert) return;
  update(queue.slice(1));
  button.onPress?.();
};

/** Atrás de Android o el gesto de regresar de VoiceOver: equivale a cancelar, o al único botón. Si hay que elegir, no cierra. */
export const dismissAlert = (alert: AppAlert): void => {
  if (currentAlert() !== alert) return;
  const { buttons, options } = alert;
  const fallback = buttons.find(({ style }) => style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined);
  if (fallback) {
    pressAlertButton(alert, fallback);
  } else if (options.cancelable) {
    update(queue.slice(1));
    options.onDismiss?.();
  }
};

/** Tocar afuera solo cierra si se puede cancelar: un doble toque no debe quitar un aviso que nadie leyó. */
export const closesOnOutsidePress = ({ buttons, options }: AppAlert): boolean =>
  !!options.cancelable || buttons.some(({ style }) => style === 'cancel');
