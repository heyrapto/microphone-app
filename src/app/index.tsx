import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientGlow } from '@/components/mic/AmbientGlow';
import { BluetoothPromptModal } from '@/components/mic/BluetoothPromptModal';
import { GainSheetModal } from '@/components/mic/GainSheetModal';
import { MicButton } from '@/components/mic/MicButton';
import { PermissionModal } from '@/components/mic/PermissionModal';
import { VoiceWaveform } from '@/components/mic/VoiceWaveform';
import { useAudioStream } from '@/hooks/use-audio-stream';

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function MicStageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    isNativeAvailable,
    status,
    statusReason,
    errorMessage,
    gain,
    muted,
    elapsedSeconds,
    level,
    peakDb,
    clipping,
    feedbackWarning,
    activeDevice,
    hasBluetoothConnected,
    hasExternalAudioConnected,
    hasMicrophonePermission,
    permanentlyDenied,
    requestPermissions,
    openSettings,
    openBluetoothSettings,
    start,
    stop,
    toggleMute,
    setGain,
    refreshDevices,
  } = useAudioStream();

  const [showBluetoothModal, setShowBluetoothModal] = useState(false);
  const [showGainSheet, setShowGainSheet] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  const isLive = status === 'live';
  const isConnecting = status === 'connecting';

  const handleMicPress = async () => {
    if (Platform.OS === 'web') return;

    if (!isNativeAvailable) {
      Alert.alert(
        'Development Build Required',
        'Expo Go only bundles standard Expo modules and cannot load custom Swift/Kotlin Bluetooth audio.\n\nBuild the development client on your iPhone with:\n• npx expo run:ios --device\n• or npx eas-cli@latest build --profile development --platform ios'
      );
      return;
    }

    if (isLive || isConnecting) {
      await stop();
      return;
    }

    // 1. Ensure microphone permission first
    if (!hasMicrophonePermission) {
      if (permanentlyDenied) {
        setShowPermissionModal(true);
        return;
      }
      const granted = await requestPermissions();
      if (!granted) {
        setShowPermissionModal(true);
        return;
      }
    }

    // 2. Refresh devices and check if Bluetooth / external speaker is connected
    const latestDevices = await refreshDevices();
    const externalReady =
      hasExternalAudioConnected ||
      latestDevices.some(
        (d) => d.isBluetooth || d.type === 'wired' || d.type === 'usb' || d.type === 'airplay'
      );

    if (!externalReady) {
      setShowBluetoothModal(true);
      return;
    }

    // 3. Bluetooth already connected -> start immediately
    await start();
  };

  const handleStartFromBluetoothModal = async () => {
    setShowBluetoothModal(false);
    await start();
  };

  const handleRequestPermissionFromModal = async () => {
    const granted = await requestPermissions();
    if (granted) {
      setShowPermissionModal(false);
      const latestDevices = await refreshDevices();
      const externalReady = latestDevices.some(
        (d) => d.isBluetooth || d.type === 'wired' || d.type === 'usb' || d.type === 'airplay'
      );
      if (!externalReady) {
        setShowBluetoothModal(true);
      } else {
        await start();
      }
    }
  };

  const alertText = !isNativeAvailable
    ? 'Expo Go preview only — build the Development Client (npx expo run:ios --device or EAS Build) for live Bluetooth mic audio.'
    : feedbackWarning
      ? 'Feedback risk — lower gain or move away from speaker'
      : errorMessage ?? statusReason;

  const speakerLabel = hasBluetoothConnected
    ? activeDevice?.name ?? 'Bluetooth Connected'
    : activeDevice?.type === 'wired' || activeDevice?.type === 'usb'
      ? activeDevice.name
      : 'Connect Speaker';

  return (
    <View style={styles.root}>
      <AmbientGlow isLive={isLive} isMuted={muted} level={level} />

      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: insets.top + 12,
            paddingBottom: Math.max(insets.bottom, 16) + 18,
          },
        ]}>
        {/* Minimal Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => setShowBluetoothModal(true)}
            style={({ pressed }) => [styles.outputPill, pressed && styles.pressed]}>
            <View
              style={[
                styles.btDot,
                {
                  backgroundColor: hasBluetoothConnected
                    ? '#22C55E'
                    : hasExternalAudioConnected
                      ? '#38BDF8'
                      : 'rgba(255, 255, 255, 0.35)',
                },
              ]}
            />
            <SymbolView
              name={{
                ios: 'dot.radiowaves.left.and.right',
                android: 'bluetooth_audio',
                web: 'bluetooth',
              }}
              size={15}
              tintColor="#FFFFFF"
            />
            <Text style={styles.outputPillText} numberOfLines={1}>
              {speakerLabel}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'ellipsis', android: 'more_vert', web: 'settings' }}
              size={20}
              tintColor="#FFFFFF"
            />
          </Pressable>
        </View>

        {/* Center Stage: Reactive Waveform + Timer */}
        <View style={styles.centerStage}>
          <VoiceWaveform isLive={isLive} isMuted={muted} level={level} />

          <View style={styles.statusBlock}>
            <Text style={styles.timerText}>
              {isLive ? formatTimer(elapsedSeconds) : isConnecting ? '••:••' : '00:00'}
            </Text>

            <Text style={styles.statusSubtitle} numberOfLines={1}>
              {isLive
                ? muted
                  ? 'Muted — tap mic icon to resume'
                  : `Live on ${activeDevice?.name ?? 'Speaker'}`
                : isConnecting
                  ? 'Connecting audio stream...'
                  : hasBluetoothConnected
                    ? `Ready • ${activeDevice?.name ?? 'Bluetooth'}`
                    : 'Tap mic to start'}
            </Text>

            <Pressable
              onPress={() => setShowGainSheet(true)}
              style={({ pressed }) => [styles.gainPill, pressed && styles.pressed]}>
              <SymbolView
                name={{ ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' }}
                size={13}
                tintColor="rgba(255, 255, 255, 0.78)"
              />
              <Text style={styles.gainPillText}>Gain {gain.toFixed(1)}x</Text>
            </Pressable>

            {alertText && (
              <View style={styles.alertPill}>
                <SymbolView
                  name={{
                    ios: 'exclamationmark.triangle.fill',
                    android: 'warning',
                    web: 'warning',
                  }}
                  size={13}
                  tintColor="#FCA5A5"
                />
                <Text style={styles.alertPillText} numberOfLines={2}>
                  {alertText}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Bottom Dock */}
        <View style={styles.bottomDock}>
          {isLive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={muted ? 'Unmute microphone' : 'Mute microphone'}
              onPress={toggleMute}
              style={({ pressed }) => [
                styles.dockCircleBtn,
                muted && styles.dockCircleActive,
                pressed && styles.pressed,
              ]}>
              <SymbolView
                name={
                  muted
                    ? { ios: 'mic.fill', android: 'mic', web: 'mic' }
                    : { ios: 'pause.fill', android: 'pause', web: 'pause' }
                }
                size={21}
                tintColor="#FFFFFF"
              />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Adjust gain"
              onPress={() => setShowGainSheet(true)}
              style={({ pressed }) => [styles.dockCircleBtn, pressed && styles.pressed]}>
              <SymbolView
                name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
                size={21}
                tintColor="#FFFFFF"
              />
            </Pressable>
          )}

          <MicButton
            status={status}
            level={level}
            isMuted={muted}
            disabled={Platform.OS === 'web'}
            onPress={handleMicPress}
          />

          {isLive || isConnecting ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop live stream"
              onPress={stop}
              style={({ pressed }) => [styles.dockCircleBtn, pressed && styles.pressed]}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={20}
                tintColor="#FFFFFF"
              />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Output speaker"
              onPress={() => setShowBluetoothModal(true)}
              style={({ pressed }) => [styles.dockCircleBtn, pressed && styles.pressed]}>
              <SymbolView
                name={{
                  ios: 'airplayaudio',
                  android: 'bluetooth_audio',
                  web: 'bluetooth',
                }}
                size={21}
                tintColor="#FFFFFF"
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Modals */}
      <BluetoothPromptModal
        visible={showBluetoothModal}
        hasBluetoothConnected={hasBluetoothConnected}
        activeDevice={activeDevice}
        onConnectBluetoothAndroid={openBluetoothSettings}
        onRefreshDevices={() => {
          void refreshDevices();
        }}
        onStartNow={handleStartFromBluetoothModal}
        onClose={() => setShowBluetoothModal(false)}
      />

      <GainSheetModal
        visible={showGainSheet}
        gain={gain}
        level={level}
        peakDb={peakDb}
        clipping={clipping}
        isLive={isLive}
        onChangeGain={setGain}
        onClose={() => setShowGainSheet(false)}
      />

      <PermissionModal
        visible={showPermissionModal}
        permanentlyDenied={permanentlyDenied}
        onRequest={handleRequestPermissionFromModal}
        onOpenSettings={openSettings}
        onClose={() => setShowPermissionModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#05050A',
  },
  safeContainer: {
    flex: 1,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  outputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '75%',
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  btDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  outputPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  statusBlock: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  timerText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 34,
    fontWeight: '300',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  statusSubtitle: {
    color: 'rgba(255, 255, 255, 0.58)',
    fontSize: 14,
    fontWeight: '500',
  },
  gainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  gainPillText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '600',
  },
  alertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    maxWidth: 320,
  },
  alertPillText: {
    color: '#FECACA',
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'center',
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  dockCircleBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockCircleActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.28)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
});
