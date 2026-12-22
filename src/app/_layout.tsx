import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { COLORS } from '../constants/theme';
import { TEXTS } from '../constants/texts';
import { audioController } from '../services/audioController';
import { migrate } from '../services/database';

export default function RootLayout() {
  useEffect(() => {
    audioController.setErrorHandler((message) => Alert.alert(TEXTS.errorTitle, message));
    // Passage en arrière-plan : on coupe immédiatement le son et la surbrillance.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        audioController.stop();
      }
    });
    return () => {
      subscription.remove();
      audioController.dispose();
    };
  }, []);

  return (
    <SQLiteProvider databaseName="clicksound.db" onInit={migrate}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.surface },
          headerTintColor: COLORS.primaryDark,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: TEXTS.categories }} />
        <Stack.Screen name="category/[id]" options={{ title: TEXTS.appName }} />
      </Stack>
    </SQLiteProvider>
  );
}
