import { useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  FadeInLeft,
  FadeInRight,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSetting, setSetting } from '@/db/app-settings.repo';
import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { chooseWhatToAdd } from '@/features/plan/plan-navigation';
import { PlanView } from '@/features/plan/plan-view.component';
import { SegmentedSwitch, type SegmentOption } from '@/shared/components/segmented-switch.component';
import { colors } from '@/shared/styles/tokens';

import { styles } from './insights.styles';
import { SpentView } from './spent-view.component';

const TAB_BAR_SPACE = 96;
const VIEW_KEY = 'insights.view';
const ENTER_MS = 280;

export enum InsightsView {
  Spent = 'spent',
  Plan = 'plan',
}

const OPTIONS: SegmentOption<InsightsView>[] = [
  { value: InsightsView.Spent, label: 'Spent', icon: 'chart.pie' },
  { value: InsightsView.Plan, label: 'Plan', icon: 'calendar.badge.clock' },
];

function toView(value: string | null | undefined): InsightsView | null {
  return value === InsightsView.Plan || value === InsightsView.Spent ? value : null;
}

// Insights holds two views: what was spent, and the plan (what is free after
// EMIs, bills and money set aside). The switch remembers the last view. With
// Plan turned off, it shows only Spent, as before.
export function InsightsScreen() {
  const insets = useSafeAreaInsets();
  const planOn = useFeature(Feature.Plan);
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<InsightsView>(() => toView(getSetting(VIEW_KEY)) ?? InsightsView.Plan);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const planY = useRef(0);
  const shown = planOn ? view : InsightsView.Spent;

  // A link such as /insights?view=plan (an editor closing) picks the view.
  const linked = toView(params.view);
  const [seenLink, setSeenLink] = useState(linked);
  if (linked !== seenLink) {
    setSeenLink(linked);
    if (linked) setView(linked);
  }

  function choose(next: InsightsView) {
    setView(next);
    setSetting(VIEW_KEY, next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function scrollToPlan(y: number) {
    scrollRef.current?.scrollTo({ y: Math.max(0, planY.current + y - 8), animated: true });
  }

  // The header's hairline fades in once the page scrolls under it.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const ruleStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [0, 16], [0, 1], Extrapolation.CLAMP) }));

  const entering = (shown === InsightsView.Plan ? FadeInRight : FadeInLeft).duration(ENTER_MS).easing(Easing.out(Easing.cubic));

  return (
    // With no switch above the page, the frame itself keeps the status bar
    // space (see TabScrollView for why the ScrollView padding must not).
    <View style={[styles.container, !planOn && { paddingTop: insets.top }]}>
      {/* The switch stays fixed above the page, so the other view is one tap away at any scroll. */}
      {planOn ? (
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <SegmentedSwitch options={OPTIONS} value={shown} onChange={choose} accessibilityLabel="Insights view" />
          {shown === InsightsView.Plan ? (
            <Animated.View entering={ZoomIn.springify().damping(16)} exiting={ZoomOut.duration(140)}>
              <Pressable accessibilityRole="button" accessibilityLabel="Add to your plan" onPress={chooseWhatToAdd} style={styles.addButton}>
                <SymbolView name="plus" size={18} weight="bold" tintColor={colors.onAccent} />
              </Pressable>
            </Animated.View>
          ) : null}
          <Animated.View style={[styles.headerRule, ruleStyle]} />
        </View>
      ) : null}

      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: 12, paddingBottom: insets.bottom + TAB_BAR_SPACE }]}>
        <Animated.View
          key={shown}
          entering={entering}
          onLayout={(event) => {
            planY.current = event.nativeEvent.layout.y;
          }}>
          {shown === InsightsView.Plan ? <PlanView onShowSpent={() => choose(InsightsView.Spent)} onScrollTo={scrollToPlan} /> : <SpentView />}
        </Animated.View>
      </Animated.ScrollView>
    </View>
  );
}
