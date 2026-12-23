import * as SecureStore from 'expo-secure-store';
import { Appearance, useColorScheme } from 'react-native';

import { readSaved } from '@/lib/saved';

/** Same palette as the website (`frontend/src/index.css`): black, white and
 *  neutral grey. Colour only ever means something: an instrument, a gain, a
 *  loss, a warning. */
const light = {
  bg: '#f4f4f4',
  surface: '#ffffff',
  surface2: '#f2f2f2',
  border: '#e2e2e2',
  borderStrong: '#8f8f8f',
  text: '#0a0a0a',
  muted: '#5a5a5a',
  accent: '#0a0a0a',
  onAccent: '#ffffff',
  accentBg: '#e6e6e6',
  paid: '#8a8a8a',
  pos: '#0a7443',
  neg: '#c12f38',
  posBg: '#e0f3e9',
  negBg: '#fde8e9',
  warn: '#8a5a00',
  warnBg: '#fdf3dc',
  /** What the see-through bars are made of, over the blur. */
  glass: 'rgba(255, 255, 255, 0.36)',
  glassSolid: 'rgba(255, 255, 255, 0.96)',
  glassEdge: 'rgba(0, 0, 0, 0.08)',
  glassPill: 'rgba(0, 0, 0, 0.09)',
};

const dark: typeof light = {
  bg: '#000000',
  surface: '#141414',
  surface2: '#222222',
  border: '#2a2a2a',
  borderStrong: '#757575',
  text: '#f5f5f5',
  muted: '#adadad',
  accent: '#ffffff',
  onAccent: '#0a0a0a',
  accentBg: '#2e2e2e',
  paid: '#7c7c7c',
  pos: '#5fd39a',
  neg: '#ff9191',
  posBg: '#1c3a31',
  negBg: '#3d2224',
  warn: '#f3c04d',
  warnBg: '#3a3120',
  glass: 'rgba(28, 28, 28, 0.36)',
  glassSolid: 'rgba(24, 24, 24, 0.97)',
  glassEdge: 'rgba(255, 255, 255, 0.14)',
  glassPill: 'rgba(255, 255, 255, 0.17)',
};

/** In the website's order, which is validated for colour blindness. */
export const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

export type Colors = typeof light;

export function useTheme() {
  const isDark = useColorScheme() === 'dark';
  return { isDark, colors: isDark ? dark : light };
}

export const FONT = 'Hanken Grotesk';
export const GUTTER = 16;
/** Smallest comfortable target for a finger. */
export const TOUCH = 48;

/** Spring with a touch of overshoot, as in Material 3 Expressive. */
export const SPRING = { damping: 22, stiffness: 320, mass: 0.9 };

export type ThemeChoice = 'auto' | 'light' | 'dark';
const THEME_KEY = 'theme';

export function readThemeChoice(): ThemeChoice {
  const saved = readSaved(THEME_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'auto';
}

export function applyThemeChoice(choice: ThemeChoice) {
  Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice);
}

export function saveThemeChoice(choice: ThemeChoice) {
  SecureStore.setItem(THEME_KEY, choice);
  applyThemeChoice(choice);
}
