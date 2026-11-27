import { SymbolView } from 'expo-symbols';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { GuideStep, type GuideStepData } from '@/shared/components/guide-step.component';
import { MockGroup, MockPhoneBack, MockRow, MockScreen, MockSectionHeader } from '@/shared/components/ios-mock.component';
import { mockColors } from '@/shared/components/ios-mock.styles';
import { colors } from '@/shared/styles/tokens';

import { styles } from './shortcut-guide.styles';

// Drawn from the iOS 26 Settings app. Back Tap is not in the simulator, so
// check these screens on a device after an iOS update.
const BACK_TAP_STEPS: GuideStepData[] = [
  {
    text: 'Open the **Settings** app and tap **Accessibility**.',
    visual: (
      <MockScreen>
        <MockGroup>
          <MockRow first settings symbol="gearshape.fill" symbolColor={mockColors.gray} label="General" dim />
          <MockRow settings symbol="accessibility" label="Accessibility" target />
          <MockRow settings symbol="button.horizontal.top.press" label="Action Button" dim />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Under **Physical and Motor**, tap **Touch**.',
    visual: (
      <MockScreen>
        <MockSectionHeader text="PHYSICAL AND MOTOR" />
        <MockGroup>
          <MockRow first settings symbol="hand.point.up.left.fill" label="Touch" target />
          <MockRow settings symbol="faceid" symbolColor={mockColors.green} label="Face ID & Attention" dim />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Scroll to the bottom and tap **Back Tap**.',
    visual: (
      <MockScreen>
        <MockGroup>
          <MockRow first settings label="Shake to Undo" dim />
          <MockRow settings label="Back Tap" value="Off" target />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Tap **Double Tap**.',
    visual: (
      <MockScreen>
        <MockGroup>
          <MockRow first settings label="Double Tap" value="None" target />
          <MockRow settings label="Triple Tap" value="None" dim />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Scroll down to **Shortcuts** and tap **Log Expense**.',
    key: true,
    visual: (
      <MockScreen>
        <MockSectionHeader text="SHORTCUTS" />
        <MockGroup>
          <MockRow first appIcon label="Log Expense" checked target />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Try it: tap the back of your iPhone twice. Kharcha opens, ready to listen.',
    visual: (
      <MockScreen>
        <MockPhoneBack label="Tap, tap" />
      </MockScreen>
    ),
  },
];

function openShortcutsApp() {
  void Linking.openURL('shortcuts://');
}

export function ShortcutGuideScreen() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        Tap the back of your iPhone twice and Kharcha opens, already listening. Say the expense; it saves by itself.
      </Text>

      <Text style={styles.label}>SET UP BACK TAP (ONCE)</Text>
      {BACK_TAP_STEPS.map((step, index) => (
        <GuideStep key={step.text} step={step} number={index + 1} />
      ))}
      <Text style={styles.note}>iOS does not let apps change Back Tap, so this step is yours.</Text>

      <Text style={styles.label}>OTHER WAYS</Text>
      <View style={styles.card}>
        <View style={styles.step}>
          <SymbolView name="mic" size={18} tintColor={colors.accent} />
          <Text style={styles.stepText}>Say “Log expense in Kharcha” to Siri.</Text>
        </View>
        <View style={[styles.step, styles.stepDivider]}>
          <SymbolView name="button.horizontal.top.press" size={18} tintColor={colors.accent} />
          <Text style={styles.stepText}>Action Button: Settings › Action Button › Shortcut › Log Expense.</Text>
        </View>
      </View>

      <Pressable accessibilityRole="button" onPress={openShortcutsApp} style={styles.button}>
        <Text style={styles.buttonText}>Open Shortcuts</Text>
      </Pressable>
    </ScrollView>
  );
}
