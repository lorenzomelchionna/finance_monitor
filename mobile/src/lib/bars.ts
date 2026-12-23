import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  makeMutable,
  useAnimatedScrollHandler,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SPRING } from '@/theme';

/** The two see-through bars over the tabs: the title on top, the
 *  navigation at the bottom. There is one of each, so their state is here
 *  and moves on the UI thread, without rendering anything. */

export const NAV_HEIGHT = 64;
export const TITLE_HEIGHT = 48;

/** 0: in view. 1: gone below the edge of the phone. */
export const navHidden = makeMutable(0);
/** How far the page in front has scrolled. */
export const pageOffset = makeMutable(0);
/** With a screen reader nobody scrolls by hand to call the bar back. */
const navPinned = makeMutable(false);

/** Travel in one direction before the bar moves, or a trembling finger would. */
const THRESHOLD = 14;

export function showNav() {
  navHidden.set(withSpring(0, SPRING));
}

export function useScreenReaderPin() {
  useEffect(() => {
    const pin = (on: boolean) => {
      navPinned.set(on);
      if (on) showNav();
    };
    void AccessibilityInfo.isScreenReaderEnabled().then(pin);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', pin);
    return () => subscription.remove();
  }, []);
}

/** Distance of the bar from the edge of the phone. */
export const useNavBottom = () => Math.max(useSafeAreaInsets().bottom, 8) + 6;

/** For the page that scrolls under the bars. */
export function useBarsScroll() {
  const y = useSharedValue(0);
  const travel = useSharedValue(0);
  const hidden = useSharedValue(false);

  useFocusEffect(
    useCallback(() => {
      // Where you have landed must always be visible.
      showNav();
      hidden.set(false);
      travel.set(0);
      pageOffset.set(y.get());
    }, [hidden, travel, y]),
  );

  return useAnimatedScrollHandler((e) => {
    const end = Math.max(0, e.contentSize.height - e.layoutMeasurement.height);
    const now = Math.min(Math.max(e.contentOffset.y, 0), end);
    const step = now - y.get();
    y.set(now);
    pageOffset.set(now);
    travel.set(Math.sign(step) === Math.sign(travel.get()) ? travel.get() + step : step);
    if (navPinned.get()) return;
    if (now <= THRESHOLD || travel.get() < -THRESHOLD) {
      if (hidden.get()) {
        hidden.set(false);
        navHidden.set(withSpring(0, SPRING));
      }
    } else if (travel.get() > THRESHOLD && !hidden.get()) {
      hidden.set(true);
      navHidden.set(withTiming(1, { duration: 240 }));
    }
  });
}
