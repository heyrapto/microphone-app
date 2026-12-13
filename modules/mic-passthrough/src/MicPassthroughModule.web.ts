import { NativeModule, registerWebModule } from 'expo';

import type {
  AudioCapabilities,
  EngineStatus,
  MicPassthroughEvents,
  OutputDevice,
  PermissionsStatus,
  StartOptions,
} from './MicPassthrough.types';

class MicPassthroughWebModule extends NativeModule<MicPassthroughEvents> {
  async start(_options: StartOptions): Promise<boolean> {
    throw new Error('Live Bluetooth microphone passthrough requires a native iOS or Android device build.');
  }
  async stop(): Promise<boolean> {
    return true;
  }
  setGain(_gain: number): void {}
  setNoiseSuppression(_enabled: boolean): void {}
  setEchoCancellation(_enabled: boolean): void {}
  setHighPassEnabled(_enabled: boolean): void {}
  async setOutputDevice(_deviceId: string): Promise<OutputDevice | null> {
    return null;
  }
  async listOutputDevices(): Promise<OutputDevice[]> {
    return [];
  }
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
  }
  async getStatus(): Promise<EngineStatus> {
    return {
      status: 'idle',
      activeDevice: null,
      gain: 1.0,
      inputLevel: 0,
      clipping: false,
      latencyEstimateMs: null,
      errorMessage: null,
    };
  }
  async getPermissionsStatus(): Promise<PermissionsStatus> {
    return {
      microphone: 'undetermined',
      bluetooth: 'undetermined',
      notifications: 'undetermined',
    };
  }
  async requestPermissions(): Promise<PermissionsStatus> {
    return this.getPermissionsStatus();
  }
  async openAppSettings(): Promise<boolean> {
    return false;
  }
  async openBluetoothSettings(): Promise<boolean> {
    return false;
  }
}

export const isNativeModuleAvailable = false;

export default registerWebModule(MicPassthroughWebModule, 'MicPassthrough');
