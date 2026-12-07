import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import * as NavigationBar from 'expo-navigation-bar';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, View, Alert, DeviceEventEmitter } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { runMigrations } from '@/src/database/migrations';
import { notificacionServicio } from '@/src/services/notificacionServicio';

export const unstable_settings = { anchor: '(tabs)' };

const AppTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: Colors.bg,
    card: Colors.bgCard,
    border: Colors.border,
    primary: Colors.primary,
    notification: Colors.accent,
    text: Colors.textPrimary,
  },
};

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      try {
        if (Platform.OS === 'android') {
          NavigationBar.setButtonStyleAsync('dark');
          NavigationBar.setBackgroundColorAsync(Colors.bgInput); // Gris claro para que contraste
        }
        await runMigrations();

        // Inicializar canales y solicitar permisos de notificaciones locales offline
        await notificacionServicio.inicializarCanales();
        const concedido = await notificacionServicio.solicitarPermisos();
        if (!concedido) {
          Alert.alert(
            'Permisos de Notificación',
            'TuVenta requiere permisos de notificación para alertarte de tus entregas y tareas pendientes en la pantalla de bloqueo de forma offline.',
            [{ text: 'Entendido' }]
          );
        }

        setDbReady(true);
      } catch (e: any) {
        setDbError(e.message ?? 'Error al inicializar la base de datos.');
      }
    }
    init();
  }, []);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('REPROGRAM_NOTIFICATIONS', () => {
      console.log('📢 [RootLayout] Evento REPROGRAM_NOTIFICATIONS recibido. Reprogramando todo...');
      notificacionServicio.reprogramarTodo();
    });
    return () => {
      console.log('🔌 [RootLayout] Removiendo listener REPROGRAM_NOTIFICATIONS...');
      subscription.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <AppContent dbReady={dbReady} dbError={dbError} />
    </SafeAreaProvider>
  );
}


function AppContent({ dbReady, dbError }: { dbReady: boolean; dbError: string | null }) {
  const insets = useSafeAreaInsets();

  if (!dbReady && !dbError) {
    return (
      <View style={styles.center}>
        <Image
          source={require('@/assets/images/logo-app.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <ActivityIndicator size="small" color={Colors.primary} style={{ marginTop: 12 }} />
        <Text style={styles.loadingText}>Iniciando TuVenta...</Text>
      </View>
    );
  }

  if (dbError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error al iniciar la base de datos</Text>
        <Text style={styles.errorDetail}>{dbError}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg, paddingBottom: insets.bottom }}>
      <ThemeProvider value={AppTheme}>
        {/* Transiciones de navegación premium — ejecutadas en el hilo nativo del SO para 60 FPS */}
        <Stack screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg },
          animation: 'slide_from_right',
          animationDuration: 200,
        }}>
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          <Stack.Screen name="venta/nueva" options={{
            presentation: 'modal',
            animation: 'fade_from_bottom',
            animationDuration: 200,
          }} />
          <Stack.Screen name="venta/[id]" />
          <Stack.Screen name="producto/nuevo" />
          <Stack.Screen name="producto/[id]" />
          <Stack.Screen name="cliente/nuevo" />
          <Stack.Screen name="cliente/[id]" />
        </Stack>
        <StatusBar style="dark" backgroundColor={Colors.bgCard} />
      </ThemeProvider>
    </View>
  );
}


const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg, gap: 4 },
  logo: { width: 200, height: 200, borderRadius: 20 },
  loadingText: { color: Colors.textSecondary, fontSize: 15, fontWeight: '500' },
  errorText: { color: Colors.dangerLight, fontSize: 17, fontWeight: '700' },
  errorDetail: { color: Colors.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: 32 },
});
