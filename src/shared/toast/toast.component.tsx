import { SymbolView } from 'expo-symbols';
import { useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { scheduleOnRN } from 'react-native-worklets';

import { SPRING } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { getToast, hideToast, subscribeToast, type ToastState } from './toast.store';
import { styles, TOP_OFFSET } from './toast.styles';

// A swipe up past this distance or speed dismisses the toast.
const DISMISS_DISTANCE = 30;
const DISMISS_VELOCITY = 500;
const SLIDE_OUT_MS = 160;

export function ToastHost() {
  const toast = useSyncExternalStore(subscribeToast, getToast);

  if (!toast) return null;

  // FullWindowOverlay draws above native views (sheets, tab bar). The toast
  // sits at the top: the iOS 26 tab bar area swallows touches at the bottom.
  // The overlay is its own native window, so it needs its own gesture root.
  return (
    <FullWindowOverlay>
      <GestureHandlerRootView pointerEvents="box-none">
        <ToastCard key={toast.id} toast={toast} />
      </GestureHandlerRootView>
    </FullWindowOverlay>
  );
}

// Keyed by toast id, so each toast starts with fresh swipe state.
function ToastCard({ toast }: { toast: ToastState }) {
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);

  const pan = usePanGesture({
    activeOffsetY: [-10, 10],
    onUpdate: (event) => {
      translateY.value = Math.min(0, event.translationY);
    },
    onDeactivate: (event) => {
      if (event.translationY < -DISMISS_DISTANCE || event.velocityY < -DISMISS_VELOCITY) {
        opacity.value = withTiming(0, { duration: SLIDE_OUT_MS });
        translateY.value = withTiming(-120, { duration: SLIDE_OUT_MS }, (finished) => {
          if (finished) scheduleOnRN(hideToast);
        });
      } else {
        translateY.value = withSpring(0, SPRING.standard);
      }
    },
  });

  const swipeStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  function handleAction() {
    toast.onAction?.();
    hideToast();
  }

  return (
    <Animated.View
      entering={FadeInUp.springify(SPRING.standard.duration).dampingRatio(1)}
      exiting={FadeOutUp.duration(160)}
      pointerEvents="box-none"
      style={[styles.wrapper, { top: insets.top + TOP_OFFSET }]}>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[styles.toast, swipeStyle]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert">
          <View style={styles.check}>
            <SymbolView name="checkmark" size={14} weight="bold" tintColor={colors.onAccent} />
          </View>
          <Text style={styles.message} numberOfLines={2}>
            {toast.message}
          </Text>
          {toast.actionLabel ? (
            <Pressable accessibilityRole="button" onPress={handleAction} hitSlop={8} style={styles.action}>
              <Text style={styles.actionText}>{toast.actionLabel}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
