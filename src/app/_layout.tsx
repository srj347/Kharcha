import { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, useFonts } from '@expo-google-fonts/space-grotesk';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { openAppDatabase } from '@/db/expo-adapter';
import { removeUnusedBillPhotos } from '@/features/bills/bill-photos';
import { setUpReminderHandling } from '@/features/plan/plan-reminders';
import { stillOnOpen } from '@/shared/motion/still-on-open.component';
import { styles } from '@/shared/styles/root.styles';
import { colors, schemeColors } from '@/shared/styles/tokens';
import { ToastHost } from '@/shared/toast/toast.component';

// Open and migrate the database once, before any screen reads from it.
openAppDatabase();
removeUnusedBillPhotos();
void SplashScreen.preventAutoHideAsync();

function navigationTheme(base: Theme, scheme: (typeof schemeColors)['light' | 'dark']): Theme {
  return {
    ...base,
    colors: { ...base.colors, background: scheme.background, card: scheme.background, text: scheme.text, primary: scheme.accent },
  };
}

// The native stack takes the header's light or dark style from this theme.
// Without it, headers stay light in dark mode and flash during transitions.
const themes = {
  light: navigationTheme(DefaultTheme, schemeColors.light),
  dark: navigationTheme(DarkTheme, schemeColors.dark),
};

// For the few root screens that show a native header.
const headerScreenOptions = {
  headerShown: true,
  headerTintColor: colors.accent,
  headerTitleStyle: { color: colors.text },
  headerStyle: { backgroundColor: colors.background },
  contentStyle: { backgroundColor: colors.background },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
} as const;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold });
  const ready = fontsLoaded || fontError !== null;
  const theme = themes[useColorScheme() === 'dark' ? 'dark' : 'light'];

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Plan reminders: shown while the app is open, and a tap opens the payment.
  useEffect(() => (ready ? setUpReminderHandling() : undefined), [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="auto" />
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }} screenLayout={stillOnOpen}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="entry"
            options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, sheetCornerRadius: 28 }}
          />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
          <Stack.Screen name="activity" options={headerScreenOptions} />
          <Stack.Screen name="activity-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="activities-guide" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="payment-method-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="payment-perk-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="split-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="bill-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="split-detail" options={headerScreenOptions} />
          <Stack.Screen name="split-person" options={headerScreenOptions} />
          <Stack.Screen name="split-share" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="recurring" options={headerScreenOptions} />
          <Stack.Screen name="recurring-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="future-expense" options={headerScreenOptions} />
          <Stack.Screen name="future-expense-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="income-editor" options={{ ...headerScreenOptions, presentation: 'modal' }} />
          <Stack.Screen name="record" />
        </Stack>
      </ThemeProvider>
      <ToastHost />
    </GestureHandlerRootView>
  );
}
