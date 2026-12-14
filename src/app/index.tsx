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
        'Expo Go does not include custom Swift/Kotlin Bluetooth audio.\n\nInstall the development build on your iPhone with:\n• npx expo run:ios --device\n• or npx eas-cli@latest build --profile development --platform ios'
      );
      return;
    }

    if (isLive || isConnecting) {
      await stop();
      return;
    }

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
    ? 'Expo Go preview — build Dev Client for live Bluetooth audio'
    : feedbackWarning
      ? 'Feedback risk — lower gain or move away from speaker'
      : errorMessage ?? statusReason;

  const speakerLabel = hasBluetoothConnected
    ? activeDevice?.name ?? 'Bluetooth'
    : activeDevice?.type === 'wired' || activeDevice?.type === 'usb'
      ? activeDevice.name
      : 'No Speaker';

  return (
    <View style={styles.root}>
      <AmbientGlow isLive={isLive} isMuted={muted} level={level} />

      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: insets.top + 10,
            paddingBottom: Math.max(insets.bottom, 14) + 12,
          },
        ]}>
        {/* Top Floating Glass Controls */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => setShowBluetoothModal(true)}
            style={({ pressed }) => [styles.glassPill, pressed && styles.pressed]}>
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
              size={14}
              tintColor="#FFFFFF"
            />
            <Text style={styles.glassPillText} numberOfLines={1}>
              {speakerLabel}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.glassCircle, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'ellipsis', android: 'more_vert', web: 'settings' }}
              size={19}
              tintColor="#FFFFFF"
            />
          </Pressable>
        </View>

        {/* Center Stage: Flowing Ribbon Mesh + Minimal Timer */}
        <View style={styles.centerStage}>
          <VoiceWaveform isLive={isLive} isMuted={muted} level={level} />

          <View style={styles.timerBlock}>
            <Text style={styles.timerText}>
              {isLive ? formatTimer(elapsedSeconds) : isConnecting ? '••:••' : '00:00'}
            </Text>

            <Text style={styles.subtitleText} numberOfLines={1}>
              {isLive
                ? muted
                  ? 'Muted'
                  : activeDevice?.name ?? 'Live'
                : isConnecting
                  ? 'Connecting...'
                  : hasBluetoothConnected
                    ? activeDevice?.name ?? 'Ready'
                    : 'Tap mic to speak'}
            </Text>

            {alertText && (
              <View style={styles.alertPill}>
                <SymbolView
                  name={{
                    ios: 'exclamationmark.triangle.fill',
                    android: 'warning',
                    web: 'warning',
                  }}
                  size={12}
                  tintColor="#FCA5A5"
                />
                <Text style={styles.alertPillText} numberOfLines={2}>
                  {alertText}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Bottom 3-Action Dock */}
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
                size={20}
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
                size={20}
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
                size={19}
                tintColor="#FFFFFF"
              />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bluetooth speaker"
              onPress={() => setShowBluetoothModal(true)}
              style={({ pressed }) => [styles.dockCircleBtn, pressed && styles.pressed]}>
              <SymbolView
                name={{
                  ios: 'airplayaudio',
                  android: 'bluetooth_audio',
                  web: 'bluetooth',
                }}
                size={20}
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
    backgroundColor: '#040407',
  },
  safeContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    gap: 12,
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '72%',
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    backgroundImage: [
      {
        type: 'linear-gradient',
        direction: '180deg',
        colorStops: [
          { color: 'rgba(255, 255, 255, 0.14)', positions: ['0%'] },
          { color: 'rgba(255, 255, 255, 0.03)', positions: ['100%'] },
        ],
      },
    ],
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  btDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  glassPillText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  glassCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    backgroundImage: [
      {
        type: 'linear-gradient',
        direction: '180deg',
        colorStops: [
          { color: 'rgba(255, 255, 255, 0.14)', positions: ['0%'] },
          { color: 'rgba(255, 255, 255, 0.03)', positions: ['100%'] },
        ],
      },
    ],
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginTop: -24,
  },
  timerBlock: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  timerText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 30,
    fontWeight: '300',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  subtitleText: {
    color: 'rgba(255, 255, 255, 0.48)',
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  alertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.3)',
    maxWidth: 320,
  },
  alertPillText: {
    color: '#FECACA',
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'center',
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  dockCircleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockCircleActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.32)',
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
});
