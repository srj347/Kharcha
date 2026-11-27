import { DynamicColorIOS, Platform, type ColorValue } from 'react-native';

import type { CategoryTint } from '@/db/types';

// Design tokens from the Kharcha UI canvas (docs/PLAN.md §10). Every colour has
// a light and a dark value; iOS switches between them by itself.
function dynamic(light: string, dark: string): ColorValue {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : light;
}

// Plain values for each scheme. The navigation theme needs plain strings, and
// it sets the native header's light or dark style.
export const schemeColors = {
  light: { background: '#F7F7F4', text: '#15171A', accent: '#1E6B52' },
  dark: { background: '#111214', text: '#F2F2EE', accent: '#4FB58E' },
} as const;

export const colors = {
  background: dynamic(schemeColors.light.background, schemeColors.dark.background),
  surface: dynamic('#FFFFFF', '#1C1D20'),
  surfaceMuted: dynamic('#EDEDE8', '#26282C'),
  // A control that sits on surfaceMuted, like a switch thumb: lighter than its track in both schemes.
  raised: dynamic('#FFFFFF', '#3A3C42'),
  text: dynamic(schemeColors.light.text, schemeColors.dark.text),
  textMuted: dynamic('#60656D', '#A3A8AF'),
  border: dynamic('#E4E4DE', '#2E3034'),
  accent: dynamic(schemeColors.light.accent, schemeColors.dark.accent),
  accentSoft: dynamic('#E3EFE9', '#1B3229'),
  onAccent: dynamic('#FFFFFF', '#0B1F17'),
  listening: dynamic('#C2410C', '#FB8B5B'),
  danger: dynamic('#B42318', '#F97066'),
  toastBackground: dynamic('#15171A', '#F2F2EE'),
  toastText: dynamic('#FFFFFF', '#15171A'),
  toastAction: dynamic('#9FD8C3', '#1E6B52'),
  scrim: 'rgba(0, 0, 0, 0.35)',
} as const;

// Plain values for each tint: background and foreground, light then dark.
// SVG drawings need plain strings.
export const tintSchemes: Record<CategoryTint, { light: [string, string]; dark: [string, string] }> = {
  green: { light: ['#E3EFE9', '#1E6B52'], dark: ['#1B3229', '#6FCBA5'] },
  amber: { light: ['#F6EBDD', '#8A4B12'], dark: ['#3A2A17', '#F0B46F'] },
  blue: { light: ['#E6EBF7', '#2F4FB0'], dark: ['#1C2540', '#8EA8F5'] },
  purple: { light: ['#EEE6F4', '#6B3F8F'], dark: ['#2D2238', '#C9A2EC'] },
  slate: { light: ['#E9ECEF', '#3F4752'], dark: ['#25292E', '#B3BCC8'] },
  rose: { light: ['#F8E5E8', '#A3324A'], dark: ['#3A1E25', '#F29AAE'] },
  teal: { light: ['#E0F1F1', '#1D6B6B'], dark: ['#163131', '#74D1D1'] },
  orange: { light: ['#FBE9DE', '#A3471B'], dark: ['#3B2418', '#F5A273'] },
};

export const tintColors = Object.fromEntries(
  Object.entries(tintSchemes).map(([tint, scheme]) => [
    tint,
    { background: dynamic(scheme.light[0], scheme.dark[0]), foreground: dynamic(scheme.light[1], scheme.dark[1]) },
  ]),
) as Record<CategoryTint, { background: ColorValue; foreground: ColorValue }>;

// Payment card faces: deep, printed-card colours with white text. They do not
// change with dark mode, like a real card.
export const cardColors: Record<CategoryTint, string> = {
  green: '#1E6B52',
  amber: '#8A5A12',
  blue: '#2A4BA8',
  purple: '#5E3685',
  slate: '#2B3038',
  rose: '#9C2F47',
  teal: '#1D6767',
  orange: '#A3471B',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 12,
  md: 16,
  lg: 20,
  pill: 999,
} as const;

export const fontSizes = {
  small: 12,
  caption: 13,
  body: 15,
  bodyLarge: 17,
  heading: 20,
  title: 30,
  amount: 44,
  amountLarge: 64,
} as const;

// Amounts use Space Grotesk (loaded in the root layout); text uses the system font.
export const fonts = {
  amount: 'SpaceGrotesk_600SemiBold',
  amountMedium: 'SpaceGrotesk_500Medium',
} as const;

export const MIN_TOUCH_SIZE = 44;
