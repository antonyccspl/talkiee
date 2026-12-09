import { Platform, ViewStyle } from 'react-native';

/** Talkiee "Forest" palette — emerald/teal on deep green ink, amber for Premium. */
export const colors = {
  primary: '#0E9F6E',
  primaryHover: '#0B8560',
  primaryDark: '#065F46',
  primaryLight: '#34D399',
  primarySoft: '#E7F7EF',
  primarySoft2: '#C8EEDC',

  teal: '#0D9488',
  tealSoft: '#E0F5F3',

  accent: '#F59E0B',
  accentSoft: '#FFF4DB',

  gold: '#B45309',
  goldSoft: '#FFF6E0',
  goldBorder: '#F9DDA0',

  ink: '#0B1F17',
  text: '#33433B',
  muted: '#6B7B73',
  faint: '#A2AFA8',

  border: '#E2EAE5',
  borderStrong: '#CCD8D1',

  bg: '#F6F9F7',
  bgTint: '#ECF5F0',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F7F5',

  success: '#15803D',
  successDot: '#22C55E',
  successSoft: '#E6F8EC',
  successBorder: '#BDEBCB',

  danger: '#E11D48',
  dangerSoft: '#FFE9EE',

  stage: '#07130E',
  stageAlt: '#10241B',
  sidebar: '#0B1F17',

  white: '#FFFFFF',
  overlay: 'rgba(7, 19, 14, 0.6)',
};

export const gradients = {
  brand: ['#047857', '#0E9F6E', '#14B8A6'] as const,
  brandSoft: ['#E7F7EF', '#F6F9F7'] as const,
  deep: ['#0B1F17', '#0F3325'] as const,
  amber: ['#F59E0B', '#FBBF24'] as const,
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 26, pill: 999 };

export const space = (n: number) => n * 4;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export type FontWeight = keyof typeof fonts;

export const shadow = (level: 1 | 2 | 3 = 1): ViewStyle => {
  const map = {
    1: { y: 1, blur: 6, op: 0.06 },
    2: { y: 8, blur: 24, op: 0.09 },
    3: { y: 18, blur: 44, op: 0.18 },
  }[level];
  if (Platform.OS === 'web') {
    return { boxShadow: `0px ${map.y}px ${map.blur}px rgba(6, 40, 28, ${map.op})` } as ViewStyle;
  }
  return {
    shadowColor: '#06281C',
    shadowOffset: { width: 0, height: map.y },
    shadowOpacity: map.op,
    shadowRadius: map.blur / 2,
    elevation: level * 3,
  };
};

export const glass = (dark = false): ViewStyle =>
  Platform.OS === 'web'
    ? ({
        backgroundColor: dark ? 'rgba(7,19,14,0.55)' : 'rgba(255,255,255,0.72)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      } as ViewStyle)
    : { backgroundColor: dark ? 'rgba(7,19,14,0.8)' : 'rgba(255,255,255,0.92)' };

export const layout = {
  maxWidth: 1180,
  narrow: 760,
  sidebar: 248,
  sidebarCollapsed: 76,
};
