import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { archiveCategory, CategoryNameTakenError, createCategory, getCategory, updateCategory } from '@/db/categories.repo';
import { CATEGORY_TINTS, type CategoryTint } from '@/db/types';
import { keywordList, MAX_KEYWORDS_PER_CATEGORY } from '@/features/extract/prompt';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { CATEGORY_SYMBOLS } from '@/shared/constants/category-icons';
import { colors, tintColors } from '@/shared/styles/tokens';

import { styles } from './category-editor.styles';

const DEFAULT_ICON = 'square.grid.2x2';
const MAX_DESCRIPTION = 250;
const MAX_KEYWORDS_TEXT = 300;

function openAiRules() {
  router.push('/settings/ai-rules');
}

// The title row of one AI field: what it is, and how much of it is used.
function FieldHeader({ symbol, title, meta }: { symbol: SFSymbol; title: string; meta: string }) {
  return (
    <View style={styles.fieldHeader}>
      <SymbolView name={symbol} size={15} tintColor={colors.accent} />
      <Text style={styles.fieldTitle}>{title}</Text>
      <Text style={styles.fieldMeta}>{meta}</Text>
    </View>
  );
}

export function CategoryEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? getCategory(id) : null));
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? DEFAULT_ICON);
  const [tint, setTint] = useState<CategoryTint>(existing?.tint ?? 'green');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [keywords, setKeywords] = useState(existing?.keywords ?? '');
  const canSave = name.trim().length > 0;
  const keywordWords = keywordList(keywords);

  function save() {
    if (!canSave) return;
    const input = { name, icon, tint, description, keywords };
    try {
      if (existing) updateCategory(existing.id, input);
      else createCategory(input);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (error: unknown) {
      const message = error instanceof CategoryNameTakenError ? error.message : 'The category could not be saved.';
      Alert.alert('Cannot save', message);
    }
  }

  function confirmArchive() {
    if (!existing) return;
    Alert.alert(`Remove ${existing.name}?`, 'Past expenses keep this category. It will not show in pickers or be used by the AI.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          try {
            archiveCategory(existing.id);
            router.back();
          } catch (error: unknown) {
            Alert.alert('Cannot remove', error instanceof Error ? error.message : 'Try again.');
          }
        },
      },
    ]);
  }

  function SaveButton() {
    return <HeaderButton label="Save" onPress={save} disabled={!canSave} />;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: existing ? 'Edit category' : 'New category', headerRight: SaveButton }} />

      <View style={styles.preview}>
        <CategoryIcon icon={icon} tint={tint} />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          maxLength={24}
          autoFocus={!existing}
          accessibilityLabel="Category name"
        />
      </View>

      <Text style={styles.label}>COLOUR</Text>
      <View style={styles.tints}>
        {CATEGORY_TINTS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={value}
            accessibilityState={{ selected: value === tint }}
            onPress={() => setTint(value)}
            style={[styles.tint, { backgroundColor: tintColors[value].foreground }, value === tint && styles.tintSelected]}>
            {value === tint ? <SymbolView name="checkmark" size={14} weight="bold" tintColor={colors.onAccent} /> : null}
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>ICON</Text>
      <View style={styles.icons}>
        {CATEGORY_SYMBOLS.map((symbol) => {
          const selected = symbol === icon;
          return (
            <Pressable
              key={symbol}
              accessibilityRole="radio"
              accessibilityLabel={symbol.replace(/\./g, ' ')}
              accessibilityState={{ selected }}
              onPress={() => setIcon(symbol)}
              style={[styles.iconCell, selected && { backgroundColor: tintColors[tint].background, borderColor: tintColors[tint].foreground }]}>
              <SymbolView name={symbol} size={20} tintColor={selected ? tintColors[tint].foreground : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>TELL THE AI WHAT GOES HERE</Text>
      <Text style={styles.sectionHint}>The AI reads both when it picks a category for what you say or for a bank SMS.</Text>

      <View style={styles.field}>
        <FieldHeader symbol="text.alignleft" title="Description" meta={`${description.length}/${MAX_DESCRIPTION}`} />
        <Text style={styles.fieldHint}>In your own words: what belongs here, and what does not.</Text>
        {/* 250 characters: the AI reads every category's text, inside a small context window. */}
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Haircuts, salon, spa, grooming. Not gym, that is Health."
          placeholderTextColor={colors.textMuted}
          style={[styles.fieldInput, styles.descriptionInput]}
          multiline
          maxLength={MAX_DESCRIPTION}
          accessibilityLabel="Description"
          accessibilityHint="In your own words, what belongs in this category and what does not"
        />
      </View>

      <View style={styles.field}>
        <FieldHeader
          symbol="tag"
          title="Keywords"
          meta={keywordWords.length > 0 ? `${Math.min(keywordWords.length, MAX_KEYWORDS_PER_CATEGORY)}/${MAX_KEYWORDS_PER_CATEGORY} used` : 'optional'}
        />
        <Text style={styles.fieldHint}>Exact words you say or see in a bank SMS: shop names, apps, brands. Put a comma between words.</Text>
        <TextInput
          value={keywords}
          onChangeText={setKeywords}
          placeholder="lakme, looks, naturals"
          placeholderTextColor={colors.textMuted}
          style={styles.fieldInput}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={MAX_KEYWORDS_TEXT}
          accessibilityLabel="Keywords"
          accessibilityHint="Shop names, apps or brands, with a comma between words"
        />
        {keywordWords.length > 0 ? (
          <View style={styles.keywordChips}>
            {keywordWords.map((word, index) => (
              <Text key={`${word}-${index}`} style={[styles.keywordChip, index >= MAX_KEYWORDS_PER_CATEGORY && styles.keywordChipUnused]}>
                {word}
              </Text>
            ))}
          </View>
        ) : null}
        {keywordWords.length > MAX_KEYWORDS_PER_CATEGORY ? (
          <Text style={styles.fieldHint}>The AI reads only the first {MAX_KEYWORDS_PER_CATEGORY} words. Put the most useful ones first.</Text>
        ) : null}
      </View>

      <Pressable accessibilityRole="link" onPress={openAiRules} style={styles.rulesTip}>
        <SymbolView name="sparkles" size={16} tintColor={colors.accent} />
        <Text style={styles.rulesTipText}>
          Must a word always go here? <Text style={styles.rulesTipLink}>Add an AI rule</Text>
        </Text>
      </Pressable>

      {existing ? (
        <Pressable accessibilityRole="button" onPress={confirmArchive} style={styles.removeButton}>
          <Text style={styles.removeText}>Remove category</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
