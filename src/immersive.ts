import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

// Hides Android's bottom bar (home / back / recent) so it never covers the app's buttons.
// Swiping up from the bottom edge brings it back for a moment.
//
// The library is loaded carefully: if the installed app was built before this library was added,
// this quietly does nothing instead of crashing. It starts working after the next rebuild.
function hideNavigationBar() {
  if (Platform.OS !== 'android') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lib = require('expo-navigation-bar');
    lib.NavigationBar.setHidden(true);
  } catch {
    // not available in this build yet
  }
}

export function useHiddenNavigationBar() {
  useEffect(() => {
    hideNavigationBar();
    // The bar can come back after a swipe or when returning to the app, so hide it again.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') hideNavigationBar();
    });
    return () => sub.remove();
  }, []);
}
