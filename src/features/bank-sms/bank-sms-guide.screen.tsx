import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { GuideStep, type GuideStepData } from '@/shared/components/guide-step.component';
import {
  MockAction,
  MockCircleButton,
  MockGroup,
  MockKeyboardBar,
  MockLargeTitle,
  MockPillButton,
  MockRow,
  MockScreen,
  MockSearchField,
  MockTile,
  MockTopBar,
} from '@/shared/components/ios-mock.component';
import { mockColors } from '@/shared/components/ios-mock.styles';
import { colors } from '@/shared/styles/tokens';

import { styles } from './bank-sms-guide.styles';

interface Point {
  symbol: SFSymbol;
  text: string;
}

// Drawn from a screen recording of the real setup on iOS 26.
const SETUP_STEPS: GuideStepData[] = [
  {
    text: 'In the **Shortcuts** app, open **Automation** and tap **+**.',
    visual: (
      <MockScreen>
        <MockTopBar right={<MockCircleButton symbol="plus" target />} />
        <MockLargeTitle text="Automation" />
      </MockScreen>
    ),
  },
  {
    text: 'Tap **Message**.',
    visual: (
      <MockScreen>
        <MockGroup>
          <MockRow first symbol="envelope.fill" label="Email" dim />
          <MockRow symbol="message.fill" symbolColor={mockColors.green} label="Message" subtitle="When I get a message from Mum" target />
          <MockRow symbol="airplane" symbolColor={mockColors.orange} label="Airplane Mode" dim />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Tap **Message Contains**, type **spent**, then tap **Done**.',
    visual: (
      <MockScreen>
        <MockGroup>
          <MockRow first label="Sender" value="Any Sender" dim />
        </MockGroup>
        <MockGroup>
          <MockRow first label="Message Contains" value="spent" target />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Choose **Run Immediately**, then tap **Next**.',
    visual: (
      <MockScreen>
        <MockTopBar right={<MockPillButton label="Next" />} />
        <MockGroup>
          <MockRow first label="Run After Confirmation" dim />
          <MockRow label="Run Immediately" checked target />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Tap **Create New Shortcut**.',
    visual: (
      <MockScreen>
        <MockTopBar title="When I Get a Message Containing ‘spent’" />
        <MockTile symbol="plus.square.on.square" label="Create New Shortcut" target />
      </MockScreen>
    ),
  },
  {
    text: 'Search for **Kharcha** and tap **Read Bank SMS**.',
    visual: (
      <MockScreen>
        <MockSearchField text="Kharcha" />
        <MockGroup>
          <MockRow first appIcon label="Log Expense" dim />
          <MockRow appIcon label="Read Bank SMS" target />
        </MockGroup>
      </MockScreen>
    ),
  },
  {
    text: 'Tap the grey word **Message**. Swipe the bar above the keyboard to the left, then tap **Shortcut Input**.',
    key: true,
    visual: (
      <MockScreen>
        <MockAction input="empty" target />
        <MockKeyboardBar />
      </MockScreen>
    ),
  },
  {
    text: 'Check that the action says **Shortcut Input**. Tap **✓** to save.',
    visual: (
      <MockScreen>
        <MockTopBar right={<MockCircleButton symbol="checkmark" target />} />
        <MockAction input="set" />
      </MockScreen>
    ),
  },
  {
    text: 'Make the same automation for **sent** and for **debited**. Banks use different words.',
    visual: (
      <MockScreen>
        <MockGroup>
          {['spent', 'sent', 'debited'].map((word, index) => (
            <MockRow
              key={word}
              first={index === 0}
              symbol="message.fill"
              symbolColor={mockColors.green}
              label={`When I Get a Message Containing ‘${word}’`}
              subtitle="Read Bank SMS"
            />
          ))}
        </MockGroup>
      </MockScreen>
    ),
  },
];

const HOW_IT_WORKS: Point[] = [
  { symbol: 'tray.and.arrow.down', text: 'New bank SMS wait in Kharcha. When you open the app, it reads them on this iPhone.' },
  { symbol: 'checkmark.circle', text: 'Clear payments are saved with the time the SMS arrived.' },
  { symbol: 'text.bubble', text: 'Unclear ones show as “bank SMS to check” on the Add tab.' },
  { symbol: 'nosign', text: 'Money received, OTPs, reminders, card bill payments and ATM withdrawals are not saved.' },
];

function openShortcutsApp() {
  void Linking.openURL('shortcuts://');
}

export function BankSmsGuideScreen() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        Add expenses from your bank SMS with no typing. iOS does not let apps read your messages, so you set up a Shortcuts automation once. Kharcha
        sees only the SMS that the automation gives to it.
      </Text>

      <Text style={styles.label}>SET UP (ONCE)</Text>
      {SETUP_STEPS.map((step, index) => (
        <GuideStep key={step.text} step={step} number={index + 1} />
      ))}

      <Pressable accessibilityRole="button" onPress={openShortcutsApp} style={styles.button}>
        <Text style={styles.buttonText}>Open Shortcuts</Text>
      </Pressable>

      <Text style={styles.label}>HOW IT WORKS</Text>
      <View style={styles.card}>
        {HOW_IT_WORKS.map((point, index) => (
          <View key={point.text} style={[styles.step, index > 0 && styles.stepDivider]}>
            <SymbolView name={point.symbol} size={18} tintColor={colors.accent} />
            <Text style={styles.stepText}>{point.text}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>iOS sometimes skips an automation. Check your bank statement for anything missing.</Text>
    </ScrollView>
  );
}
