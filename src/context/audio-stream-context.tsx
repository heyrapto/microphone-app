import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { usePermissions } from '@/hooks/use-permissions';
import MicPassthrough, {
  isNativeModuleAvailable,
  type AudioCapabilities,
  type BufferPreset,
  type OutputDevice,
  type PassthroughStatus,
  type PermissionsStatus,
} from '@/native/MicPassthrough';

const KEEP_AWAKE_TAG = 'live-mic-passthrough';

const DEFAULT_CAPABILITIES: AudioCapabilities = {
  supportsNoiseSuppression: true,
  supportsEchoCancellation: false,
  supportsDeviceSelection: true,
  supportsNativeRoutePicker: false,
  sampleRate: 48000,
  outputFramesPerBuffer: 240,
  hasLowLatencyFeature: false,
};

interface AudioStreamContextValue {
  isNativeAvailable: boolean;
  status: PassthroughStatus;
  statusReason: string | null;
  errorMessage: string | null;
  gain: number;
  muted: boolean;
  elapsedSeconds: number;
  level: number;
  peakDb: number;
  clipping: boolean;
  feedbackWarning: boolean;
  devices: OutputDevice[];
  activeDevice: OutputDevice | null;
  selectedDeviceId: string;
  hasBluetoothConnected: boolean;
  hasExternalAudioConnected: boolean;
  capabilities: AudioCapabilities;
  latencyEstimateMs: number | null;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  highPassEnabled: boolean;
  bufferPreset: BufferPreset;
  keepAwakeEnabled: boolean;
  permissions: PermissionsStatus;
  hasMicrophonePermission: boolean;
  permanentlyDenied: boolean;
  requestPermissions: () => Promise<boolean>;
  openSettings: () => Promise<void>;
  openBluetoothSettings: () => Promise<boolean>;
  start: () => Promise<boolean>;
  stop: () => Promise<void>;
  toggleMute: () => void;
  setGain: (value: number) => void;
  setNoiseSuppression: (enabled: boolean) => void;
  setEchoCancellation: (enabled: boolean) => void;
  setHighPassEnabled: (enabled: boolean) => void;
  setBufferPreset: (preset: BufferPreset) => void;
  setKeepAwakeEnabled: (enabled: boolean) => void;
  selectOutputDevice: (deviceId: string) => Promise<void>;
  refreshDevices: () => Promise<OutputDevice[]>;
}

const AudioStreamContext = createContext<AudioStreamContextValue | null>(null);

export function AudioStreamProvider({ children }: { children: React.ReactNode }) {
  const {
    permissions,
    hasMicrophonePermission,
    permanentlyDenied,
    refresh: refreshPermissions,
    requestAll,
    openSettings,
  } = usePermissions();

  const [status, setStatus] = useState<PassthroughStatus>('idle');
  const [statusReason, setStatusReason] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [gain, setGainState] = useState<number>(1.2);
  const [muted, setMuted] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [level, setLevel] = useState<number>(0);
  const [peakDb, setPeakDb] = useState<number>(-96);
  const [clipping, setClipping] = useState<boolean>(false);
  const [feedbackWarning, setFeedbackWarning] = useState<boolean>(false);
  const [devices, setDevices] = useState<OutputDevice[]>([]);
  const [activeDevice, setActiveDevice] = useState<OutputDevice | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('auto');
  const [capabilities, setCapabilities] = useState<AudioCapabilities>(DEFAULT_CAPABILITIES);
  const [latencyEstimateMs, setLatencyEstimateMs] = useState<number | null>(null);

  const [noiseSuppression, setNoiseSuppressionState] = useState<boolean>(true);
  const [echoCancellation, setEchoCancellationState] = useState<boolean>(false);
  const [highPassEnabled, setHighPassEnabledState] = useState<boolean>(true);
  const [bufferPreset, setBufferPresetState] = useState<BufferPreset>('lowLatency');
  const [keepAwakeEnabled, setKeepAwakeEnabled] = useState<boolean>(true);

  const gainRef = useRef(gain);
  const mutedRef = useRef(muted);

  const syncFromNative = useCallback(async () => {
    try {
      const [caps, engineStatus, outputDevices] = await Promise.all([
        MicPassthrough.getCapabilities(),
        MicPassthrough.getStatus(),
        MicPassthrough.listOutputDevices(),
      ]);
      setCapabilities(caps);
      setStatus(engineStatus.status);
      setLatencyEstimateMs(engineStatus.latencyEstimateMs);
      setDevices(outputDevices);
      const active =
        engineStatus.activeDevice ??
        outputDevices.find((d) => d.isActive) ??
        outputDevices[0] ??
        null;
      setActiveDevice(active);
    } catch {
      // Ignore transient errors during initial sync (e.g. web fallback)
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const [caps, engineStatus, outputDevices] = await Promise.all([
          MicPassthrough.getCapabilities(),
          MicPassthrough.getStatus(),
          MicPassthrough.listOutputDevices(),
        ]);
        if (cancelled) return;
        setCapabilities(caps);
        setStatus(engineStatus.status);
        setLatencyEstimateMs(engineStatus.latencyEstimateMs);
        setDevices(outputDevices);
        const active =
          engineStatus.activeDevice ??
          outputDevices.find((d) => d.isActive) ??
          outputDevices[0] ??
          null;
        setActiveDevice(active);
      } catch {
        // Ignore transient errors during initial sync (e.g. web fallback)
      }
    };

    void init();

    const stateSub = MicPassthrough.addListener('onStateChange', (ev) => {
      setStatus(ev.status);
      setStatusReason(ev.reason ?? null);
      if (ev.status === 'live') {
        setErrorMessage(null);
        setElapsedSeconds(0);
      }
      if (ev.status !== 'live') {
        setLevel(0);
        setPeakDb(-96);
        setClipping(false);
        setFeedbackWarning(false);
        setElapsedSeconds(0);
        mutedRef.current = false;
        setMuted(false);
      }
      MicPassthrough.getStatus()
        .then((s) => setLatencyEstimateMs(s.latencyEstimateMs))
        .catch(() => {});
    });

    const levelSub = MicPassthrough.addListener('onLevel', (ev) => {
      setLevel(ev.level);
      setPeakDb(ev.peakDb);
      setClipping(ev.clipping);
      setFeedbackWarning(ev.feedbackWarning);
    });

    const devicesSub = MicPassthrough.addListener('onDevicesChanged', (ev) => {
      setDevices(ev.devices);
      setActiveDevice(ev.activeDevice ?? ev.devices.find((d) => d.isActive) ?? null);
    });

    const errorSub = MicPassthrough.addListener('onError', (ev) => {
      setErrorMessage(ev.message);
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncFromNative();
      }
    });

    return () => {
      cancelled = true;
      stateSub.remove();
      levelSub.remove();
      devicesSub.remove();
      errorSub.remove();
      appStateSub.remove();
    };
  }, [syncFromNative]);

  useEffect(() => {
    if (status === 'live' && keepAwakeEnabled) {
      activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } else {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    }
  }, [status, keepAwakeEnabled]);

  useEffect(() => {
    if (status !== 'live') {
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [status]);

  const start = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setStatusReason(null);

    let micGranted = hasMicrophonePermission;
    if (!micGranted) {
      micGranted = await requestAll();
    }
    if (!micGranted) {
      setErrorMessage('Microphone permission is required before starting.');
      return false;
    }

    try {
      mutedRef.current = false;
      setMuted(false);
      await MicPassthrough.start({
        outputDeviceId: selectedDeviceId,
        gain: gainRef.current,
        noiseSuppression,
        echoCancellation,
        highPassEnabled,
        bufferPreset,
      });
      await refreshPermissions();
      await syncFromNative();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to start microphone stream.';
      setErrorMessage(message);
      setStatus('error');
      return false;
    }
  }, [
    bufferPreset,
    echoCancellation,
    hasMicrophonePermission,
    highPassEnabled,
    noiseSuppression,
    refreshPermissions,
    requestAll,
    selectedDeviceId,
    syncFromNative,
  ]);

  const stop = useCallback(async () => {
    try {
      await MicPassthrough.stop();
      setStatus('idle');
      setStatusReason(null);
      setLevel(0);
      setClipping(false);
      setFeedbackWarning(false);
      mutedRef.current = false;
      setMuted(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to stop microphone stream.';
      setErrorMessage(message);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    MicPassthrough.setGain(nextMuted ? 0 : gainRef.current);
  }, []);

  const setGain = useCallback((value: number) => {
    const clamped = Math.min(Math.max(value, 0), 4.0);
    gainRef.current = clamped;
    setGainState(clamped);
    if (!mutedRef.current) {
      MicPassthrough.setGain(clamped);
    }
  }, []);

  const setNoiseSuppression = useCallback((enabled: boolean) => {
    setNoiseSuppressionState(enabled);
    MicPassthrough.setNoiseSuppression(enabled);
  }, []);

  const setEchoCancellation = useCallback((enabled: boolean) => {
    setEchoCancellationState(enabled);
    MicPassthrough.setEchoCancellation(enabled);
  }, []);

  const setHighPassEnabled = useCallback((enabled: boolean) => {
    setHighPassEnabledState(enabled);
    MicPassthrough.setHighPassEnabled(enabled);
  }, []);

  const setBufferPreset = useCallback(
    (preset: BufferPreset) => {
      setBufferPresetState(preset);
      if (status === 'live') {
        MicPassthrough.start({
          outputDeviceId: selectedDeviceId,
          gain: mutedRef.current ? 0 : gainRef.current,
          noiseSuppression,
          echoCancellation,
          highPassEnabled,
          bufferPreset: preset,
        }).catch(() => {});
      }
    },
    [echoCancellation, highPassEnabled, noiseSuppression, selectedDeviceId, status]
  );

  const selectOutputDevice = useCallback(async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    try {
      const selected = await MicPassthrough.setOutputDevice(deviceId);
      if (selected) {
        setActiveDevice(selected);
      }
      const list = await MicPassthrough.listOutputDevices();
      setDevices(list);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not switch output device.';
      setErrorMessage(message);
    }
  }, []);

  const refreshDevices = useCallback(async (): Promise<OutputDevice[]> => {
    try {
      const list = await MicPassthrough.listOutputDevices();
      setDevices(list);
      setActiveDevice(list.find((d) => d.isActive) ?? list[0] ?? null);
      return list;
    } catch {
      return [];
    }
  }, []);

  const openBluetoothSettings = useCallback(async () => {
    if (typeof MicPassthrough.openBluetoothSettings === 'function') {
      return await MicPassthrough.openBluetoothSettings();
    }
    return false;
  }, []);

  const hasBluetoothConnected =
    devices.some((d) => d.isBluetooth) || Boolean(activeDevice?.isBluetooth);

  const hasExternalAudioConnected =
    hasBluetoothConnected ||
    devices.some((d) => d.type === 'wired' || d.type === 'usb' || d.type === 'airplay') ||
    Boolean(
      activeDevice &&
        (activeDevice.type === 'wired' ||
          activeDevice.type === 'usb' ||
          activeDevice.type === 'airplay')
    );

  return (
    <AudioStreamContext.Provider
      value={{
        isNativeAvailable: isNativeModuleAvailable,
        status,
        statusReason,
        errorMessage,
        gain,
        muted,
        elapsedSeconds: status === 'live' ? elapsedSeconds : 0,
        level,
        peakDb,
        clipping,
        feedbackWarning,
        devices,
        activeDevice,
        selectedDeviceId,
        hasBluetoothConnected,
        hasExternalAudioConnected,
        capabilities,
        latencyEstimateMs,
        noiseSuppression,
        echoCancellation,
        highPassEnabled,
        bufferPreset,
        keepAwakeEnabled,
        permissions,
        hasMicrophonePermission,
        permanentlyDenied,
        requestPermissions: requestAll,
        openSettings,
        openBluetoothSettings,
        start,
        stop,
        toggleMute,
        setGain,
        setNoiseSuppression,
        setEchoCancellation,
        setHighPassEnabled,
        setBufferPreset,
        setKeepAwakeEnabled,
        selectOutputDevice,
        refreshDevices,
      }}>
      {children}
    </AudioStreamContext.Provider>
  );
}

export function useAudioStream() {
  const ctx = useContext(AudioStreamContext);
  if (!ctx) {
    throw new Error('useAudioStream must be used inside AudioStreamProvider');
  }
  return ctx;
}
