import { router, Stack } from 'expo-router';

import { HeaderButton } from '@/shared/components/header-button.component';
import { stillOnOpen } from '@/shared/motion/still-on-open.component';
import { colors } from '@/shared/styles/tokens';

function close() {
  router.dismiss();
}

function DoneButton() {
  return <HeaderButton label="Done" onPress={close} />;
}

export default function SettingsLayout() {
  return (
    <Stack
      screenLayout={stillOnOpen}
      screenOptions={{
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.text },
        headerStyle: { backgroundColor: colors.background },
        contentStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
      }}>
      <Stack.Screen name="index" options={{ title: 'Settings', headerRight: DoneButton }} />
      <Stack.Screen name="categories" options={{ title: 'Categories' }} />
      <Stack.Screen name="category" options={{ title: 'Category' }} />
      <Stack.Screen name="ai-rules" options={{ title: 'AI rules' }} />
      <Stack.Screen name="shortcut" options={{ title: 'Log Expense' }} />
      <Stack.Screen name="bank-sms" options={{ title: 'Read Bank SMS' }} />
      <Stack.Screen name="activities" options={{ title: 'Activities' }} />
      <Stack.Screen name="payment-methods" options={{ title: 'Payment methods' }} />
      <Stack.Screen name="payment-method" options={{ title: '' }} />
    </Stack>
  );
}
