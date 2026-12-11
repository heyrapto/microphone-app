import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, type Permission } from 'react-native';

import MicPassthrough, { type PermissionsStatus } from '@/native/MicPassthrough';

const INITIAL_STATUS: PermissionsStatus = {
  microphone: 'undetermined',
  bluetooth: Platform.OS === 'ios' ? 'granted' : 'undetermined',
  notifications: Platform.OS === 'ios' ? 'granted' : 'undetermined',
};

export function usePermissions() {
  const [permissions, setPermissions] = useState<PermissionsStatus>(INITIAL_STATUS);
  const [permanentlyDenied, setPermanentlyDenied] = useState(false);
  const [checking, setChecking] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await MicPassthrough.getPermissionsStatus();
      setPermissions(next);
      if (next.microphone === 'granted') {
        setPermanentlyDenied(false);
      }
      return next;
    } catch {
      return INITIAL_STATUS;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadPermissions = async () => {
      try {
        const next = await MicPassthrough.getPermissionsStatus();
        if (!cancelled) {
          setPermissions(next);
          if (next.microphone === 'granted') {
            setPermanentlyDenied(false);
          }
        }
      } catch {
        // Ignore initial lookup failure
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    };

    void loadPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void loadPermissions();
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const requestAll = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') return false;

    if (Platform.OS === 'ios') {
      const res = await MicPassthrough.requestPermissions?.();
      if (res) {
        setPermissions(res);
        setPermanentlyDenied(res.microphone === 'denied');
        return res.microphone === 'granted';
      }
      const next = await refresh();
      return next.microphone === 'granted';
    }

    const toRequest: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : 33;

    if (apiLevel >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      toRequest.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    }
    if (apiLevel >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
      toRequest.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }

    const results = await PermissionsAndroid.requestMultiple(toRequest);
    const micResult = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    const btResult = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
      ? results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
      : PermissionsAndroid.RESULTS.GRANTED;
    const notifResult = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      ? results[PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS]
      : PermissionsAndroid.RESULTS.GRANTED;

    const micGranted = micResult === PermissionsAndroid.RESULTS.GRANTED;
    if (micResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      setPermanentlyDenied(true);
    } else if (micGranted) {
      setPermanentlyDenied(false);
    }

    setPermissions({
      microphone: micGranted ? 'granted' : 'denied',
      bluetooth:
        !btResult || btResult === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied',
      notifications:
        !notifResult || notifResult === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied',
    });

    return micGranted;
  }, [refresh]);

  const openSettings = useCallback(async () => {
    await MicPassthrough.openAppSettings();
  }, []);

  return {
    permissions,
    hasMicrophonePermission: permissions.microphone === 'granted',
    hasBluetoothPermission: permissions.bluetooth === 'granted',
    hasNotificationPermission: permissions.notifications === 'granted',
    permanentlyDenied,
    checking,
    refresh,
    requestAll,
    openSettings,
  };
}
