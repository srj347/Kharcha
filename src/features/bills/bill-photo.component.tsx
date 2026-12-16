import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { common } from '@/features/split/split-common.styles';
import { enter, layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { styles } from './bill-editor.styles';
import { billPhotoFile, PhotoSource } from './bill-photos';

interface BillPhotoProps {
  photoPath: string | null;
  reading: boolean;
  readCount: number | null; // items read from the photo in this editor
  canScan: boolean; // the bill has no items yet
  onScan: (source: PhotoSource) => void;
  onRemove: () => void;
}

function chooseSource(onScan: (source: PhotoSource) => void) {
  Keyboard.dismiss();
  ActionSheetIOS.showActionSheetWithOptions({ title: 'Scan the bill', options: ['Take Photo', 'Choose from Photos', 'Cancel'], cancelButtonIndex: 2 }, (index) => {
    if (index === 0) onScan(PhotoSource.Camera);
    else if (index === 1) onScan(PhotoSource.Photos);
  });
}

// The full photo, to check the items against it. Pinch to zoom.
function PhotoViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait']}>
      <View style={styles.viewer}>
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent contentContainerStyle={styles.viewerContent} showsVerticalScrollIndicator={false}>
          <Image source={{ uri }} style={styles.viewerImage} contentFit="contain" accessibilityLabel="Bill photo" />
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Close the photo" onPress={onClose} hitSlop={8} style={[styles.viewerClose, { top: insets.top + 8 }]}>
          <SymbolView name="xmark" size={16} weight="semibold" tintColor="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

export function BillPhoto({ photoPath, reading, readCount, canScan, onScan, onRemove }: BillPhotoProps) {
  const [viewing, setViewing] = useState(false);

  if (reading) {
    return (
      <Animated.View entering={enter()} layout={layout()} style={[common.group, common.row]}>
        <View style={styles.photoIcon}>
          <ActivityIndicator color={colors.accent} />
        </View>
        <View style={common.rowText}>
          <Text style={common.rowTitle}>Reading the bill…</Text>
          <Text style={common.rowMeta}>This takes a few seconds, on this iPhone.</Text>
        </View>
      </Animated.View>
    );
  }

  if (photoPath) {
    const uri = billPhotoFile(photoPath).uri;
    const meta = readCount === null ? 'Tap to see it' : `Read ${readCount === 1 ? '1 item' : `${readCount} items`}. Check them against the photo.`;
    return (
      <Animated.View entering={enter()} layout={layout()} style={common.group}>
        <Pressable accessibilityRole="button" accessibilityLabel="See the bill photo" onPress={() => setViewing(true)} style={({ pressed }) => [common.row, pressed && common.rowPressed]}>
          <Image source={{ uri }} style={styles.photoThumb} contentFit="cover" />
          <View style={common.rowText}>
            <Text style={common.rowTitle}>Bill photo</Text>
            <Text style={common.rowMeta}>{meta}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove the bill photo" onPress={onRemove} hitSlop={8} style={styles.remove}>
            <SymbolView name="xmark.circle.fill" size={18} tintColor={colors.textMuted} />
          </Pressable>
        </Pressable>
        {viewing ? <PhotoViewer uri={uri} onClose={() => setViewing(false)} /> : null}
      </Animated.View>
    );
  }

  if (!canScan) return null;
  return (
    <Animated.View entering={enter()} layout={layout()} style={common.group}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Takes or picks a photo of the bill and reads its items"
        onPress={() => chooseSource(onScan)}
        style={({ pressed }) => [common.row, pressed && common.rowPressed]}>
        <View style={common.iconButton}>
          <SymbolView name="doc.text.viewfinder" size={18} tintColor={colors.accent} />
        </View>
        <View style={common.rowText}>
          <Text style={common.rowTitle}>Scan the bill</Text>
          <Text style={common.rowMeta}>Take a photo or pick one. Kharcha reads the items on this iPhone.</Text>
        </View>
        <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}
