import { Text, View } from 'react-native';

import { tintColors } from '@/shared/styles/tokens';

import { styles } from './person-avatar.styles';
import { avatarTint, initials } from './split-format';

interface PersonAvatarProps {
  id: string;
  name: string;
  size?: number;
}

export function PersonAvatar({ id, name, size = 40 }: PersonAvatarProps) {
  const palette = tintColors[avatarTint(id)];
  return (
    <View
      accessible={false}
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.background }]}>
      <Text style={[styles.letters, { color: palette.foreground, fontSize: size * 0.38 }]}>{initials(name)}</Text>
    </View>
  );
}
