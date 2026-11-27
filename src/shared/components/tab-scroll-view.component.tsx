import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// A scrolling tab screen. Inside the native tabs, a ScrollView whose own
// padding holds the status bar height ends up with that height twice (a large
// gap above the content). So the status bar space goes on a plain frame around
// the ScrollView, and the content padding only adds the usual 12.
export function TabScrollView({ style, children, ...props }: ScrollViewProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[frame.root, style, { paddingTop: insets.top }]}>
      <ScrollView contentInsetAdjustmentBehavior="never" style={frame.scroll} {...props}>
        {children}
      </ScrollView>
    </View>
  );
}

const frame = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
});
