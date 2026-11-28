import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useRef, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { MAX_KEYWORDS_PER_CATEGORY } from '@/features/extract/prompt';
import { exit, fadeIn, layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { styles } from './category-editor.styles';
import { addKeywords } from './keywords';

interface KeywordFieldProps {
  keywords: string[];
  onChangeKeywords: (keywords: string[]) => void;
  // The word being typed. The editor adds it on Save too, so it is not lost.
  draft: string;
  onChangeDraft: (draft: string) => void;
}

const REMOVE_HIT_SLOP = { top: 10, bottom: 10, left: 6, right: 10 };

// Stable keys, so a removed chip fades out and the rest slide over. Old data
// can hold the same word twice, so a repeat gets a number.
function chipKeys(keywords: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return keywords.map((word) => {
    const base = word.toLowerCase();
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}#${count}`;
  });
}

// Keywords as chips: type a word and press Return (or Add) to add it; tap the
// cross on a chip to remove it. A typed or pasted comma also adds the word
// before it, so old habits still work.
export function KeywordField({ keywords, onChangeKeywords, draft, onChangeDraft }: KeywordFieldProps) {
  const full = keywords.length >= MAX_KEYWORDS_PER_CATEGORY;
  const hasDraft = draft.trim().length > 0;
  const keys = chipKeys(keywords);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  function add(text: string) {
    const next = addKeywords(keywords, text);
    if (next.length > keywords.length) void Haptics.selectionAsync();
    onChangeKeywords(next);
  }

  function changeText(text: string) {
    // A space typed after a comma would start the next word with a space.
    if (!text.includes(',')) {
      onChangeDraft(text.trimStart());
      return;
    }
    const pieces = text.split(',');
    const rest = pieces.pop() ?? '';
    add(pieces.join(','));
    onChangeDraft(rest.trimStart());
  }

  // Return adds the word and keeps the keyboard up for the next one; with
  // nothing typed, Return closes the keyboard.
  function submit() {
    if (!hasDraft) {
      inputRef.current?.blur();
      return;
    }
    add(draft);
    onChangeDraft('');
  }

  function remove(index: number) {
    void Haptics.selectionAsync();
    onChangeKeywords(keywords.filter((_, at) => at !== index));
  }

  return (
    <View style={styles.keywordBody}>
      {keywords.length > 0 ? (
        <Animated.View layout={layout()} style={styles.keywordChips}>
          {keywords.map((word, index) => {
            const unused = index >= MAX_KEYWORDS_PER_CATEGORY;
            return (
              <Animated.View
                key={keys[index]}
                entering={fadeIn()}
                exiting={exit()}
                layout={layout()}
                style={[styles.keywordChip, unused && styles.keywordChipUnused]}>
                <Text style={[styles.keywordChipText, unused && styles.keywordChipTextUnused]} numberOfLines={1}>
                  {word}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${word}`}
                  hitSlop={REMOVE_HIT_SLOP}
                  onPress={() => remove(index)}
                  style={({ pressed }) => pressed && styles.keywordRemovePressed}>
                  <SymbolView name="xmark.circle.fill" size={16} tintColor={unused ? colors.textMuted : colors.accent} />
                </Pressable>
              </Animated.View>
            );
          })}
        </Animated.View>
      ) : null}

      {full ? (
        <Text style={styles.keywordFull}>
          {keywords.length > MAX_KEYWORDS_PER_CATEGORY
            ? `The AI reads only the first ${MAX_KEYWORDS_PER_CATEGORY}. Remove the ones you need least.`
            : `All ${MAX_KEYWORDS_PER_CATEGORY} used. Remove one to add another.`}
        </Text>
      ) : (
        <View style={styles.keywordInputRow}>
          <SymbolView name="plus" size={13} weight="semibold" tintColor={colors.textMuted} />
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={changeText}
            onSubmitEditing={submit}
            submitBehavior="submit"
            placeholder="Add a shop, app or brand"
            placeholderTextColor={colors.textMuted}
            style={styles.keywordInput}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Add a keyword"
            accessibilityHint="Type a shop name, app or brand, then press Return"
          />
          {/* Always mounted, hidden while empty: mounting it on the first
              keystroke slowed that frame enough to drop typed letters. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${draft.trim()}`}
            accessibilityElementsHidden={!hasDraft}
            importantForAccessibility={hasDraft ? 'auto' : 'no-hide-descendants'}
            disabled={!hasDraft}
            onPress={submit}
            style={[styles.keywordAddButton, !hasDraft && styles.keywordAddHidden]}>
            <Text style={styles.keywordAddText}>Add</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
