// app/_layout.tsx
import { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { UserProvider } from '../context/UserContext';
import { NotificationProvider } from '../context/NotificationContext';
import { RaiteProvider } from '../context/RaiteContext';
import AlertHost from '../components/ui/AlertHost';
import ErrorState from '../components/common/ErrorState';
import { useUpdatesOnForeground } from '../hooks/useUpdatesOnForeground';
import { trackScreen } from '../services/analyticsService';
import { initMonitoring, captureError, wrapRoot } from '../services/monitoring';

initMonitoring();
// La pantalla de inicio se queda hasta que cargue la letra, para que no haya un destello vacío.
void SplashScreen.preventAutoHideAsync().catch(() => {});

/** Error boundary de expo-router: reporta el error y ofrece reintentar. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    captureError(error, { source: 'root-error-boundary' });
  }, [error]);
  return <ErrorState message="Algo salió mal. Intenta de nuevo." onRetry={retry} />;
}

/** Registra la pantalla actual (ruta sin IDs) en la analítica; no renderiza nada. */
function ScreenTracker() {
  const pathname = usePathname();
  useEffect(() => {
    void trackScreen(pathname);
  }, [pathname]);
  return null;
}

function RootLayout() {
  useUpdatesOnForeground();
  const [fontsLoaded, fontsError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold });
  // Si la letra falla, la app abre con la del sistema en vez de quedarse en blanco.
  const ready = fontsLoaded || !!fontsError;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  return (
    <NotificationProvider>
      <UserProvider>
        <RaiteProvider>
          {/* La app siempre es oscura: sin esto, Android en modo claro pone la hora en negro. */}
          <StatusBar style="light" />
          <ScreenTracker />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="login" options={{ gestureEnabled: false }} />
            <Stack.Screen name="(drawer)" options={{ gestureEnabled: false }} />
            <Stack.Screen name="index" options={{ gestureEnabled: false }} />
            <Stack.Screen name="reset-password" options={{ gestureEnabled: false }} />
            <Stack.Screen name="auth-callback" options={{ gestureEnabled: false }} />
          </Stack>
          <AlertHost />
        </RaiteProvider>
      </UserProvider>
    </NotificationProvider>
  );
}

export default wrapRoot(RootLayout);
