import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import { ActionSheetIOS, Alert, ScrollView, Text, View } from 'react-native';

import { listCategories } from '@/db/categories.repo';
import { deleteCategoryRule, listCategoryRules, saveCategoryRule } from '@/db/category-rules.repo';
import { CategoryRuleSource, type CategoryRule } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { HeaderButton } from '@/shared/components/header-button.component';
import { ListRow } from '@/shared/components/list-row.component';

import { styles } from './category-rules.styles';

// Asks for a category, then saves the word with it.
function pickCategory(term: string, title: string) {
  const categories = listCategories();
  ActionSheetIOS.showActionSheetWithOptions(
    { title, options: [...categories.map((category) => category.name), 'Cancel'], cancelButtonIndex: categories.length },
    (index) => {
      const picked = categories[index];
      if (!picked) return;
      saveCategoryRule({ term, categoryId: picked.id, source: CategoryRuleSource.Text });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  );
}

function addRule() {
  Alert.prompt('New rule', 'A word in what you say or in a bank SMS, like salon or swiggy.', (word) => {
    if (word?.trim()) pickCategory(word, `Which category is "${word.trim()}"?`);
  });
}

function AddButton() {
  return <HeaderButton label="Add" accessibilityLabel="Add rule" onPress={addRule} />;
}

function openRule(rule: CategoryRule) {
  ActionSheetIOS.showActionSheetWithOptions(
    { title: `"${rule.term}" → ${rule.categoryName}`, options: ['Change category', 'Delete rule', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
    (index) => {
      if (index === 0) pickCategory(rule.term, `Which category is "${rule.term}"?`);
      if (index === 1) deleteCategoryRule(rule.id);
    },
  );
}

// The words the AI learned from category changes, and the ones the user
// added. A rule wins over the AI, so a wrong one must be easy to delete.
export function CategoryRulesScreen() {
  const rules = useDbQuery(() => listCategoryRules(), 'category-rules');

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerRight: AddButton }} />
      {rules.length === 0 ? (
        <Text style={styles.empty}>No rules yet. When you change the category of an expense, Kharcha learns its note as a rule.</Text>
      ) : (
        <View>
          {rules.map((rule, index) => (
            <ListRow
              key={rule.id}
              first={index === 0}
              last={index === rules.length - 1}
              symbol={rule.source === CategoryRuleSource.Correction ? 'arrow.triangle.2.circlepath' : 'text.cursor'}
              label={rule.term}
              value={rule.categoryName}
              onPress={() => openRule(rule)}
            />
          ))}
        </View>
      )}
      <Text style={styles.footnote}>
        When a rule word is in what you say, in a bank SMS or in the note, Kharcha uses its category instead of the AI&apos;s choice. Tap a rule to change or
        delete it.
      </Text>
    </ScrollView>
  );
}
