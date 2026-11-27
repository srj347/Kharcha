import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// WhatsApp's brand green, so the button reads as "WhatsApp" at a glance.
export const WHATSAPP_GREEN = '#25D366';

// A WhatsApp-style mark: a round speech bubble with a tail at the lower
// left and a phone inside. Drawn here, so the app needs no logo file.
export function WhatsAppIcon({ size = 22, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 24 24" style={{ position: 'absolute' }}>
        <Path d="M3.2 20.8 L4.63 16.66 A9 9 0 1 1 7.5 19.29 Z" fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
      </Svg>
      <SymbolView name="phone.fill" size={size * 0.42} tintColor={color} style={{ marginTop: -size * 0.04 }} />
    </View>
  );
}
