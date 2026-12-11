export type PassthroughStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'disconnected'
  | 'error';

export type BufferPreset = 'lowLatency' | 'stable';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export interface OutputDevice {
  id: string;
  name: string;
  type:
    | 'bluetooth_a2dp'
    | 'ble_headset'
    | 'ble_speaker'
    | 'ble_broadcast'
    | 'hearing_aid'
    | 'airplay'
    | 'wired'
    | 'usb'
    | 'speaker'
    | 'earpiece'
    | 'other';
  isBluetooth: boolean;
  isActive: boolean;
}

export interface StartOptions {
  outputDeviceId?: string | null;
  gain?: number;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  highPassEnabled?: boolean;
  bufferPreset?: BufferPreset;
}

export interface AudioCapabilities {
  supportsNoiseSuppression: boolean;
  supportsEchoCancellation: boolean;
  supportsDeviceSelection: boolean;
  supportsNativeRoutePicker: boolean;
  sampleRate: number;
  outputFramesPerBuffer: number;
  hasLowLatencyFeature: boolean;
}

export interface EngineStatus {
  status: PassthroughStatus;
  activeDevice: OutputDevice | null;
  gain: number;
  inputLevel: number;
  clipping: boolean;
  latencyEstimateMs: number | null;
  errorMessage?: string | null;
}

export interface PermissionsStatus {
  microphone: PermissionState;
  bluetooth: PermissionState;
  notifications: PermissionState;
}

export interface StateChangeEvent {
  status: PassthroughStatus;
  reason?: string | null;
}

export interface LevelEvent {
  level: number;
  peakDb: number;
  clipping: boolean;
  feedbackWarning: boolean;
}

export interface DevicesChangedEvent {
  devices: OutputDevice[];
  activeDevice: OutputDevice | null;
}

export interface ErrorEvent {
  code: string;
  message: string;
}

export type MicPassthroughEvents = {
  onStateChange(event: StateChangeEvent): void;
  onLevel(event: LevelEvent): void;
  onDevicesChanged(event: DevicesChangedEvent): void;
  onError(event: ErrorEvent): void;
};
