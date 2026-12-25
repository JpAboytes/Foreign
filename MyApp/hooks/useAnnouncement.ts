import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * VoiceOver dice `message` cada vez que cambia. En iOS `accessibilityLiveRegion` no hace nada; en Android
 * basta con ella, y anunciar también aquí lo diría dos veces.
 */
export function useAnnouncement(message: string | null | undefined, { onMount = false } = {}): void {
  const last = useRef(onMount ? undefined : message);
  useEffect(() => {
    if (last.current === message) return;
    last.current = message;
    // En cola, para no cortar lo que VoiceOver dice del botón que se acaba de tocar.
    if (message && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    }
  }, [message]);
}
