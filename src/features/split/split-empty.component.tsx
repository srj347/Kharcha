import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { CategoryIcon } from '@/shared/components/category-icon.component';
import { MOCK_FONT_SCALE } from '@/shared/components/ios-mock.styles';
import { colors } from '@/shared/styles/tokens';

import { PersonAvatar } from './person-avatar.component';
import { QrCode } from './qr-code.component';
import { CARD_INK, CARD_PAPER } from './share-card.styles';
import { styles } from './split-empty.styles';

// The Split tab before the first split: three drawn panels show the flow
// (a bill, the shares, a QR that gets paid) in place of a paragraph.
// VoiceOver reads one label for the whole picture.

const fontScale = { maxFontSizeMultiplier: MOCK_FONT_SCALE };

// Sample people. The avatar colour comes from the id: these ids give
// teal, purple and rose, so no two avatars match.
const SAMPLE_PEOPLE = [
  { id: 'sample-person-you', name: 'You' },
  { id: 'split-sample-aman', name: 'Aman' },
  { id: 'sample-person-riya', name: 'Riya' },
];

// Not a payment link: the drawing must never pay anyone.
const SAMPLE_QR_VALUE = 'kharcha-split-sample';

const A11Y_LABEL =
  'Split a bill in seconds. Tap Split on any expense. Kharcha works out each share and makes a UPI QR with the amount filled in, so friends pay you back.';

function Panel({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={styles.panel}>{children}</View>
      <Text {...fontScale} style={styles.caption} numberOfLines={1}>
        {caption}
      </Text>
    </View>
  );
}

function Arrow() {
  return (
    <View style={styles.arrow}>
      <SymbolView name="chevron.right" size={12} weight="bold" tintColor={colors.textMuted} />
    </View>
  );
}

export function SplitEmpty() {
  return (
    <View style={styles.container} accessible accessibilityLabel={A11Y_LABEL}>
      <Text {...fontScale} style={styles.title}>
        Split a bill in seconds
      </Text>
      <View style={styles.flow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Panel caption="Pick a bill">
          <CategoryIcon icon="fork.knife" tint="amber" size="small" />
          <Text {...fontScale} style={styles.billName} numberOfLines={1}>
            Dinner
          </Text>
          <Text {...fontScale} style={styles.billAmount} numberOfLines={1}>
            ₹1,200
          </Text>
        </Panel>
        <Arrow />
        <Panel caption="Split it">
          <View style={styles.shares}>
            {SAMPLE_PEOPLE.map((person) => (
              <View key={person.id} style={styles.share}>
                <PersonAvatar id={person.id} name={person.name} size={20} />
                <Text {...fontScale} style={styles.shareAmount} numberOfLines={1}>
                  ₹400
                </Text>
              </View>
            ))}
          </View>
        </Panel>
        <Arrow />
        <Panel caption="Get paid">
          <View>
            <QrCode value={SAMPLE_QR_VALUE} size={44} color={CARD_INK} background={CARD_PAPER} />
            <View style={styles.paidBadge}>
              <SymbolView name="checkmark" size={9} weight="heavy" tintColor={colors.onAccent} />
            </View>
          </View>
          <Text {...fontScale} style={styles.qrAmount} numberOfLines={1}>
            ₹400
          </Text>
        </Panel>
      </View>
    </View>
  );
}
