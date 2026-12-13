import { NativeModule, requireOptionalNativeModule } from 'expo';

import type {
  AudioCapabilities,
  EngineStatus,
  MicPassthroughEvents,
  OutputDevice,
  PermissionsStatus,
  StartOptions,
} from './MicPassthrough.types';

declare class MicPassthroughNativeModule extends NativeModule<MicPassthroughEvents> {
  start(options: StartOptions): Promise<boolean>;
  stop(): Promise<boolean>;
  setGain(gain: number): void;
  setNoiseSuppression(enabled: boolean): void;
  setEchoCancellation(enabled: boolean): void;
  setHighPassEnabled(enabled: boolean): void;
  setOutputDevice(deviceId: string): Promise<OutputDevice | null>;
  listOutputDevices(): Promise<OutputDevice[]>;
  getCapabilities(): Promise<AudioCapabilities>;
  getStatus(): Promise<EngineStatus>;
  getPermissionsStatus(): Promise<PermissionsStatus>;
  requestPermissions?(): Promise<PermissionsStatus>;
  openAppSettings(): Promise<boolean>;
  openBluetoothSettings(): Promise<boolean>;
}

const nativeModule =
  requireOptionalNativeModule<MicPassthroughNativeModule>('MicPassthrough');

export const isNativeModuleAvailable = nativeModule !== null;

const fallbackStub = {
  addListener() {
    return { remove() {} };
  },
  async start() {
    throw new Error(
      'Native MicPassthrough module is not available in Expo Go. Use a development build (npx expo run:ios --device or EAS Build).'
    );
  },
  async stop() {
    return true;
  },
  setGain() {},
  setNoiseSuppression() {},
  setEchoCancellation() {},
  setHighPassEnabled() {},
  async setOutputDevice() {
    return null;
  },
  async listOutputDevices() {
    return [];
  },
  async getCapabilities(): Promise<AudioCapabilities> {
    return {
      supportsNoiseSuppression: false,
      supportsEchoCancellation: false,
      supportsDeviceSelection: false,
      supportsNativeRoutePicker: false,
      sampleRate: 48000,
      outputFramesPerBuffer: 240,
      hasLowLatencyFeature: false,
    };
  },
  async getStatus(): Promise<EngineStatus> {
    return {
      status: 'idle',
      activeDevice: null,
      gain: 1.2,
      inputLevel: 0,
      clipping: false,
      latencyEstimateMs: null,
      errorMessage: null,
    };
  },
  async getPermissionsStatus(): Promise<PermissionsStatus> {
    return {
      microphone: 'undetermined',
      bluetooth: 'undetermined',
      notifications: 'undetermined',
    };
  },
  async requestPermissions(): Promise<PermissionsStatus> {
    return {
      microphone: 'undetermined',
      bluetooth: 'undetermined',
      notifications: 'undetermined',
    };
  },
  async openAppSettings() {
    return false;
  },
  async openBluetoothSettings() {
    return false;
  },
} as unknown as MicPassthroughNativeModule;

export default nativeModule ?? fallbackStub;
