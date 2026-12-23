import { Link, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import AppText from '../components/ui/AppText';
import { colors, spacing } from '../theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Página no encontrada' }} />
      <View style={styles.container} testID="not-found">
        <AppText variant="headline" style={styles.text}>
          Esta pantalla no existe.
        </AppText>
        <Link href="/" style={styles.link}>
          <AppText variant="label" color={colors.primary}>
            Volver al inicio
          </AppText>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  text: { textAlign: 'center' },
  link: { padding: spacing.md },
});
