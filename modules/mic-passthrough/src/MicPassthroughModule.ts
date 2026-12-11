import { NativeModule, requireNativeModule } from 'expo';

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
}

export default requireNativeModule<MicPassthroughNativeModule>('MicPassthrough');
