import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const TAG = 'aluva-check';

/** Max brightness (the white screen doubles as a face fill light) and no screen sleep. */
export function useTestEnvironment(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let saved: number | null = null;
    let cancelled = false;
    void activateKeepAwakeAsync(TAG).catch(() => undefined);
    void (async () => {
      try {
        saved = await Brightness.getBrightnessAsync();
        if (!cancelled) await Brightness.setBrightnessAsync(1);
      } catch {
        // Brightness control unavailable; the check still works.
      }
    })();
    return () => {
      cancelled = true;
      deactivateKeepAwake(TAG);
      const restore =
        Platform.OS === 'android'
          ? Brightness.restoreSystemBrightnessAsync()
          : saved != null
            ? Brightness.setBrightnessAsync(saved)
            : Promise.resolve();
      void restore.catch(() => undefined);
    };
  }, [active]);
}
