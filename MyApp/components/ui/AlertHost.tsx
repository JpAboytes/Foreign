import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { Keyboard, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { motion, spacing } from '../../theme';
import {
  closesOnOutsidePress, currentAlert, dismissAlert, pressAlertButton, subscribeToAlerts, type AlertButton, type AppAlert,
} from '../../utils/alerts';
import AppText from './AppText';
import Button from './Button';
import DialogCard from './DialogCard';

/** Más largo que esto no cabe en medio renglón. */
const SHORT_LABEL = 12;

const variantOf = ({ style }: AlertButton, isMenu: boolean) => {
  if (style === 'destructive') return 'danger';
  return style === 'cancel' || isMenu ? 'secondary' : 'primary';
};

function AlertCard({ alert }: { alert: AppAlert }) {
  const { title, message, buttons } = alert;
  const isMenu = buttons.length > 2;
  const stacked = isMenu || buttons.some(({ text }) => text.length > SHORT_LABEL);
  // En columna, cancelar va hasta abajo; en renglón, a la izquierda.
  const cancels = buttons.filter(({ style }) => style === 'cancel');
  const rest = buttons.filter(({ style }) => style !== 'cancel');
  const ordered = stacked ? [...rest, ...cancels] : [...cancels, ...rest];

  const dismiss = () => dismissAlert(alert);

  return (
    <DialogCard onPressOutside={closesOnOutsidePress(alert) ? dismiss : undefined} onEscape={dismiss} testID="app-alert">
      <ScrollView bounces={false} style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.text}>
          <AppText variant="title" accessibilityRole="header">{title}</AppText>
          {!!message && <AppText>{message}</AppText>}
        </View>
        <View style={stacked ? styles.column : styles.row}>
          {ordered.map((button) => (
            <Button
              key={button.text}
              title={button.text}
              variant={variantOf(button, isMenu)}
              onPress={() => pressAlertButton(alert, button)}
              style={!stacked && styles.half}
            />
          ))}
        </View>
      </ScrollView>
    </DialogCard>
  );
}

/** Dibuja los avisos de `utils/alerts` encima de todo. Va una sola vez, en `app/_layout.tsx`. */
export default function AlertHost() {
  const alert = useSyncExternalStore(subscribeToAlerts, currentAlert, currentAlert);
  // Se sigue dibujando mientras se desvanece.
  const last = useRef<AppAlert | null>(null);
  if (alert) last.current = alert;

  useEffect(() => {
    if (alert) Keyboard.dismiss();
  }, [alert]);

  // iOS no abre un Modal si otra pantalla ya tiene uno arriba (elegir amigos, agregar lugar): esto va sobre todos.
  if (Platform.OS === 'ios') {
    if (!alert) return null;
    return (
      // Uno nuevo por aviso, para que VoiceOver pase a él cuando salen seguidos.
      <FullWindowOverlay key={alert.id} unstable_accessibilityContainerViewIsModal>
        <Animated.View entering={FadeIn.duration(motion.fast)} style={styles.fill}>
          <AlertCard alert={alert} />
        </Animated.View>
      </FullWindowOverlay>
    );
  }

  return (
    <Modal
      visible={!!alert}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (alert) dismissAlert(alert);
      }}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {last.current && <AlertCard key={last.current.id} alert={last.current} />}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.xl },
  text: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  column: { gap: spacing.md },
  half: { flexGrow: 1, flexBasis: 120 },
});
