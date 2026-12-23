import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

const KINDS = {
  tick: AndroidHaptics.Segment_Tick,
  confirm: AndroidHaptics.Confirm,
  reject: AndroidHaptics.Reject,
};

/** Follows the phone's settings: who has turned touch feedback off feels nothing. */
export function haptic(kind: keyof typeof KINDS = 'tick') {
  void performAndroidHapticsAsync(KINDS[kind]).catch(() => {});
}
