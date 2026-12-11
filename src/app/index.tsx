import { Slider } from '@expo/ui/community/slider';
import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LevelMeter } from '@/components/mic/LevelMeter';
import { MicButton } from '@/components/mic/MicButton';
import { OutputSelector } from '@/components/mic/OutputSelector';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAudioStream } from '@/hooks/use-audio-stream';
import { useTheme } from '@/hooks/use-theme';
import type { PassthroughStatus } from '@/native/MicPassthrough';

function getStatusMeta(status: PassthroughStatus) {
  switch (status) {
    case 'live':
      return { label: 'LIVE', color: '#16A34A', bg: 'rgba(22, 163, 74, 0.16)' };
    case 'connecting':
      return { label: 'CONNECTING', color: '#D97706', bg: 'rgba(217, 119, 6, 0.16)' };
    case 'disconnected':
      return { label: 'DISCONNECTED', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.16)' };
    case 'error':
      return { label: 'ERROR', color: '#DC2626', bg: 'rgba(220, 38, 38, 0.16)' };
    default:
      return { label: 'IDLE', color: '#6B7280', bg: 'rgba(107, 114, 128, 0.16)' };
  }
}

export default function MicHomeScreen() {
  const safeAreaInsets = useSafeAreaInsets();
  const theme = useTheme();
  const {
    status,
    statusReason,
    errorMessage,
    gain,
    level,
    peakDb,
    clipping,
    feedbackWarning,
    devices,
    activeDevice,
    selectedDeviceId,
    capabilities,
    latencyEstimateMs,
    noiseSuppression,
    echoCancellation,
    highPassEnabled,
    hasMicrophonePermission,
    permanentlyDenied,
    requestPermissions,
    openSettings,
    toggle,
    setGain,
    setNoiseSuppression,
    setEchoCancellation,
    setHighPassEnabled,
    selectOutputDevice,
    refreshDevices,
  } = useAudioStream();

  const statusMeta = getStatusMeta(status);
  const isLive = status === 'live';

  const containerPadding = {
    paddingTop: Platform.OS === 'web' ? Spacing.six : safeAreaInsets.top + Spacing.three,
    paddingBottom: safeAreaInsets.bottom + BottomTabInset + Spacing.four,
  };

  return (
    <ThemedView style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, containerPadding]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleCol}>
              <ThemedText type="subtitle">Live Mic</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {activeDevice ? `Out: ${activeDevice.name}` : 'No output selected'}
                {isLive && latencyEstimateMs != null
                  ? ` • ~${Math.round(latencyEstimateMs)} ms app`
                  : ''}
              </ThemedText>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
              <View style={[styles.statusDot, { backgroundColor: statusMeta.color }]} />
              <Text style={[styles.statusText, { color: statusMeta.color }]}>
                {statusMeta.label}
              </Text>
            </View>
          </View>

          {/* Alert / Feedback Banner */}
          {(feedbackWarning || errorMessage || statusReason) && (
            <View
              style={[
                styles.alertBanner,
                {
                  backgroundColor:
                    feedbackWarning || status === 'error'
                      ? 'rgba(220, 38, 38, 0.14)'
                      : 'rgba(245, 158, 11, 0.14)',
                  borderColor:
                    feedbackWarning || status === 'error' ? '#DC2626' : '#F59E0B',
                },
              ]}>
              <SymbolView
                name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
                size={18}
                tintColor={feedbackWarning || status === 'error' ? '#EF4444' : '#F59E0B'}
              />
              <ThemedText type="small" style={styles.alertText}>
                {feedbackWarning
                  ? 'Feedback risk detected! Lower gain or move the phone away from the speaker.'
                  : errorMessage ?? statusReason}
              </ThemedText>
            </View>
          )}

          {!feedbackWarning && !errorMessage && !statusReason && (
            <ThemedView type="backgroundElement" style={styles.tipBanner}>
              <SymbolView
                name={{ ios: 'info.circle', android: 'info', web: 'info' }}
                size={16}
                tintColor={theme.textSecondary}
              />
              <ThemedText type="small" themeColor="textSecondary" style={styles.alertText}>
                Keep the phone away from the speaker to avoid feedback.
              </ThemedText>
            </ThemedView>
          )}

          {/* Permission Gate */}
          {!hasMicrophonePermission && Platform.OS !== 'web' && (
            <ThemedView type="backgroundElement" style={styles.permissionCard}>
              <ThemedText type="smallBold">Microphone Access Needed</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {permanentlyDenied
                  ? 'Microphone permission was denied. Enable it in System Settings to stream your voice.'
                  : 'Allow microphone access (and Bluetooth/Notifications on Android) to stream audio to your speaker.'}
              </ThemedText>
              <Pressable
                onPress={permanentlyDenied ? openSettings : requestPermissions}
                style={({ pressed }) => [styles.permButton, pressed && { opacity: 0.85 }]}>
                <Text style={styles.permButtonText}>
                  {permanentlyDenied ? 'Open System Settings' : 'Grant Permissions'}
                </Text>
              </Pressable>
            </ThemedView>
          )}

          {/* Main Start/Stop Button */}
          <MicButton
            status={status}
            level={level}
            disabled={Platform.OS === 'web'}
            onPress={toggle}
          />

          {/* Gain + Live Input Meter */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <LevelMeter level={level} peakDb={peakDb} clipping={clipping} isLive={isLive} />

            <View style={styles.divider} />

            <View style={styles.gainHeader}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                MIC GAIN
              </ThemedText>
              <Pressable onPress={() => setGain(1.0)} hitSlop={8}>
                <ThemedText type="smallBold" style={styles.gainValue}>
                  {gain.toFixed(2)}x (tap to reset)
                </ThemedText>
              </Pressable>
            </View>

            <Slider
              value={gain}
              minimumValue={0.2}
              maximumValue={4.0}
              step={0.05}
              minimumTrackTintColor="#2563EB"
              maximumTrackTintColor={theme.backgroundSelected}
              onValueChange={setGain}
            />
          </ThemedView>

          {/* Output Speaker Picker */}
          <OutputSelector
            devices={devices}
            activeDevice={activeDevice}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectOutputDevice}
            onRefresh={refreshDevices}
          />

          {/* Audio Processing Toggles */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              AUDIO PROCESSING
            </ThemedText>

            {capabilities.supportsNoiseSuppression && (
              <View style={styles.toggleRow}>
                <View style={styles.toggleCopy}>
                  <ThemedText type="default">Noise Suppression</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Reduces room hiss between phrases
                  </ThemedText>
                </View>
                <Switch
                  value={noiseSuppression}
                  onValueChange={setNoiseSuppression}
                  trackColor={{ false: theme.backgroundSelected, true: '#2563EB' }}
                />
              </View>
            )}

            {capabilities.supportsEchoCancellation && (
              <View style={styles.toggleRow}>
                <View style={styles.toggleCopy}>
                  <ThemedText type="default">Echo Cancellation</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Helps reduce speaker echo pickup
                  </ThemedText>
                </View>
                <Switch
                  value={echoCancellation}
                  onValueChange={setEchoCancellation}
                  trackColor={{ false: theme.backgroundSelected, true: '#2563EB' }}
                />
              </View>
            )}

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <ThemedText type="default">90 Hz Low-Cut Filter</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Cuts handling thumps and wind rumble
                </ThemedText>
              </View>
              <Switch
                value={highPassEnabled}
                onValueChange={setHighPassEnabled}
                trackColor={{ false: theme.backgroundSelected, true: '#2563EB' }}
              />
            </View>
          </ThemedView>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerTitleCol: {
    flex: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  alertText: {
    flex: 1,
  },
  permissionCard: {
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  permButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  permButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(128, 128, 128, 0.25)',
    marginVertical: 2,
  },
  gainHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gainValue: {
    color: '#3B82F6',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
});
