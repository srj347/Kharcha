import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { CategoryTint } from '@/db/types';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { colors, tintColors } from '@/shared/styles/tokens';
import { formatINR } from '@/shared/utils/money';

import { MOCK_FONT_SCALE, styles } from './activity-explainer.styles';

// Explains on the empty Activities tab how an activity differs from a category:
// a drawn Goa trip that holds expenses from three categories, then how an
// expense joins an activity.

interface SampleExpense {
  note: string;
  category: string;
  icon: string;
  tint: CategoryTint;
  paise: number;
}

// The default categories, so the picture matches what the user sees in History.
const SAMPLE: SampleExpense[] = [
  { note: 'Lunch', category: 'Food', icon: 'fork.knife', tint: 'green', paise: 80000 },
  { note: 'Cab', category: 'Travel', icon: 'car', tint: 'blue', paise: 120000 },
  { note: 'Shirt', category: 'Shopping', icon: 'bag', tint: 'purple', paise: 150000 },
];
const SAMPLE_TOTAL = SAMPLE.reduce((sum, expense) => sum + expense.paise, 0);

const SAMPLE_LABEL = `Example: a Goa trip activity of ${formatINR(SAMPLE_TOTAL)} holds ${SAMPLE.map(
  (expense) => `${expense.note} ${formatINR(expense.paise)} in ${expense.category}`,
).join(', ')}.`;

const fontScale = { maxFontSizeMultiplier: MOCK_FONT_SCALE };

function SampleTrip() {
  return (
    <View style={styles.card} accessible accessibilityRole="image" accessibilityLabel={SAMPLE_LABEL}>
      <View style={styles.tripRow}>
        <CategoryIcon icon="airplane" tint="blue" />
        <View style={styles.tripText}>
          <Text style={styles.eyebrow} {...fontScale}>
            ACTIVITY
          </Text>
          <Text style={styles.tripName} {...fontScale}>
            Goa trip
          </Text>
        </View>
        <Text style={styles.tripTotal} {...fontScale}>
          {formatINR(SAMPLE_TOTAL)}
        </Text>
      </View>
      <View style={styles.expenses}>
        {SAMPLE.map((expense) => (
          <View key={expense.note} style={styles.expenseRow}>
            <CategoryIcon icon={expense.icon} tint={expense.tint} size="small" />
            <Text style={styles.expenseNote} numberOfLines={1} {...fontScale}>
              {expense.note}
            </Text>
            <View style={[styles.chip, { backgroundColor: tintColors[expense.tint].background }]}>
              <Text style={[styles.chipText, { color: tintColors[expense.tint].foreground }]} {...fontScale}>
                {expense.category}
              </Text>
            </View>
            <Text style={styles.expenseAmount} {...fontScale}>
              {formatINR(expense.paise)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Meaning({ icon, tint, term, text }: { icon: string; tint: CategoryTint; term: string; text: string }) {
  return (
    <View style={styles.line}>
      <CategoryIcon icon={icon} tint={tint} size="small" />
      <Text style={styles.lineText}>
        <Text style={styles.bold}>{term}</Text> {text}
      </Text>
    </View>
  );
}

function Way({ icon, children }: { icon: SFSymbol; children: ReactNode }) {
  return (
    <View style={styles.line}>
      <View style={styles.wayIcon}>
        <SymbolView name={icon} size={15} tintColor={colors.accent} />
      </View>
      <Text style={styles.lineText}>{children}</Text>
    </View>
  );
}

// The picture and what it means. It goes above the templates.
export function ActivityExplainer() {
  return (
    <View style={styles.root}>
      <SampleTrip />

      <View style={styles.group}>
        <Meaning icon="fork.knife" tint="green" term="A category is what kind of spend." text="Every expense has one." />
        <Meaning icon="airplane" tint="blue" term="An activity is what it was for." text="It adds up expenses from any category." />
        <Text style={styles.note}>An expense in an activity still counts in its category on Insights.</Text>
      </View>
    </View>
  );
}

// The ways an expense joins an activity. It goes below the templates.
export function ActivityWays() {
  return (
    <View style={styles.root}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        HOW EXPENSES JOIN
      </Text>
      <View style={styles.group}>
        <Way icon="mic">
          Say <Text style={styles.bold}>“lunch in Goa 800”</Text>. Kharcha puts it in your Goa trip.
        </Way>
        <Way icon="flag">
          Tap <Text style={styles.bold}>Activity</Text> when you add or edit an expense.
        </Way>
        <Way icon="airplane.departure">
          On the trip, turn on <Text style={styles.bold}>Add new expenses here</Text>. Each new expense then joins it.
        </Way>
      </View>
    </View>
  );
}
