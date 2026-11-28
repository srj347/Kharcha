import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';

import { listActivitySummaries } from '@/db/activities.repo';
import { listCategories } from '@/db/categories.repo';
import { listCategoryRules } from '@/db/category-rules.repo';
import { listPaymentMethods } from '@/db/payment-methods.repo';
import { countTransactions } from '@/db/transactions.repo';
import { PaymentKind } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { Feature, setFeatureOn } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { ListRow } from '@/shared/components/list-row.component';
import { colors } from '@/shared/styles/tokens';

import { exportCsv } from './export-csv';
import { styles } from './settings.styles';
import { SummarySettings } from './summary-settings.component';

function openCategories() {
  router.push('/settings/categories');
}

function openAiRules() {
  router.push('/settings/ai-rules');
}

function openShortcutGuide() {
  router.push('/settings/shortcut');
}

function openBankSmsGuide() {
  router.push('/settings/bank-sms');
}

function openPaymentMethods() {
  router.push('/settings/payment-methods');
}

function openActivities() {
  router.push('/settings/activities');
}

function toggleActivities(on: boolean) {
  setFeatureOn(Feature.Activities, on);
}

function toggleSplit(on: boolean) {
  setFeatureOn(Feature.Split, on);
}

function togglePlan(on: boolean) {
  setFeatureOn(Feature.Plan, on);
}

export function SettingsScreen() {
  const counts = useDbQuery(
    () => ({
      categories: listCategories().length,
      aiRules: listCategoryRules().length,
      expenses: countTransactions(),
      activities: listActivitySummaries({ includeDone: true }).length,
      // Cash is always there, so only saved cards, accounts and UPI IDs count.
      paymentMethods: listPaymentMethods().filter((method) => method.kind !== PaymentKind.Cash).length,
    }),
    'settings-counts',
  );
  const activitiesOn = useFeature(Feature.Activities);
  const splitOn = useFeature(Feature.Split);
  const planOn = useFeature(Feature.Plan);
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      await exportCsv();
    } catch (error: unknown) {
      console.warn('[export] failed', error);
      Alert.alert('Export failed', 'The CSV file could not be created. Try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>SHORTCUTS</Text>
      <View style={styles.group}>
        <ListRow first symbol="hand.tap" label="Log Expense" onPress={openShortcutGuide} />
        <ListRow last symbol="text.bubble" label="Read Bank SMS" onPress={openBankSmsGuide} />
      </View>

      <SummarySettings />

      <Text style={styles.sectionTitle}>EXPENSES</Text>
      <View style={styles.group}>
        <ListRow first symbol="square.grid.2x2" label="Categories" value={String(counts.categories)} onPress={openCategories} />
        {activitiesOn ? <ListRow symbol="flag" label="Activities" value={String(counts.activities)} onPress={openActivities} /> : null}
        <ListRow
          symbol="creditcard"
          label="Payment methods"
          value={counts.paymentMethods > 0 ? String(counts.paymentMethods) : undefined}
          onPress={openPaymentMethods}
        />
        <ListRow last symbol="sparkles" label="AI rules" value={counts.aiRules > 0 ? String(counts.aiRules) : undefined} onPress={openAiRules} />
      </View>

      <Text style={styles.sectionTitle}>PREVIEW FEATURES</Text>
      <View style={styles.group}>
        <ListRow
          first
          symbol="flag"
          label="Activities"
          trailing={
            <Switch style={{ alignSelf: 'center' }} value={activitiesOn} onValueChange={toggleActivities} trackColor={{ true: colors.accent }} accessibilityLabel="Activities" />
          }
        />
        <ListRow
          symbol="person.2"
          label="Split expenses"
          trailing={<Switch style={{ alignSelf: 'center' }} value={splitOn} onValueChange={toggleSplit} trackColor={{ true: colors.accent }} accessibilityLabel="Split expenses" />}
        />
        <ListRow
          last
          symbol="calendar.badge.clock"
          label="Plan"
          trailing={<Switch style={{ alignSelf: 'center' }} value={planOn} onValueChange={togglePlan} trackColor={{ true: colors.accent }} accessibilityLabel="Plan" />}
        />
      </View>

      <Text style={styles.sectionTitle}>YOUR DATA</Text>
      <View style={styles.group}>
        <ListRow
          first
          last
          symbol="square.and.arrow.up"
          label={exporting ? 'Exporting…' : 'Export as CSV'}
          value={`${counts.expenses} expenses`}
          onPress={handleExport}
          chevron={false}
        />
      </View>
      <Text style={styles.footnote}>
        Kharcha keeps your expenses only on this iPhone. They are included in your iPhone’s iCloud backup. Voice and AI run on the device.
      </Text>

      <Text style={styles.version}>Kharcha {Constants.expoConfig?.version ?? ''}</Text>
    </ScrollView>
  );
}
