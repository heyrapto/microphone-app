import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAudioStream } from '@/hooks/use-audio-stream';
import { useTheme } from '@/hooks/use-theme';

function DiagnosticRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.diagRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="code">{value}</ThemedText>
    </View>
  );
}

export default function SettingsScreen() {
  const safeAreaInsets = useSafeAreaInsets();
  const theme = useTheme();
  const {
    capabilities,
    latencyEstimateMs,
    bufferPreset,
    keepAwakeEnabled,
    permissions,
    setBufferPreset,
    setKeepAwakeEnabled,
    openSettings,
  } = useAudioStream();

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
          <ThemedText type="subtitle">Settings</ThemedText>

          {/* Buffer Preset */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              BUFFER & LATENCY PRESET
            </ThemedText>
            <View style={styles.presetRow}>
              <Pressable
                onPress={() => setBufferPreset('lowLatency')}
                style={[
                  styles.presetButton,
                  {
                    backgroundColor:
                      bufferPreset === 'lowLatency' ? '#2563EB' : theme.background,
                  },
                ]}>
                <Text
                  style={[
                    styles.presetTitle,
                    { color: bufferPreset === 'lowLatency' ? '#FFFFFF' : theme.text },
                  ]}>
                  Low Delay
                </Text>
                <Text
                  style={[
                    styles.presetSub,
                    {
                      color:
                        bufferPreset === 'lowLatency'
                          ? 'rgba(255,255,255,0.85)'
                          : theme.textSecondary,
                    },
                  ]}>
                  5 ms buffer
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setBufferPreset('stable')}
                style={[
                  styles.presetButton,
                  {
                    backgroundColor:
                      bufferPreset === 'stable' ? '#2563EB' : theme.background,
                  },
                ]}>
                <Text
                  style={[
                    styles.presetTitle,
                    { color: bufferPreset === 'stable' ? '#FFFFFF' : theme.text },
                  ]}>
                  Stable
                </Text>
                <Text
                  style={[
                    styles.presetSub,
                    {
                      color:
                        bufferPreset === 'stable'
                          ? 'rgba(255,255,255,0.85)'
                          : theme.textSecondary,
                    },
                  ]}>
                  10–15 ms buffer
                </Text>
              </Pressable>
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Use Stable if you hear crackling on older devices or crowded Bluetooth environments.
            </ThemedText>
          </ThemedView>

          {/* Session Options */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              SESSION
            </ThemedText>
            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <ThemedText type="default">Keep Screen Awake While Live</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Audio keeps streaming even if you lock the screen manually
                </ThemedText>
              </View>
              <Switch
                value={keepAwakeEnabled}
                onValueChange={setKeepAwakeEnabled}
                trackColor={{ false: theme.backgroundSelected, true: '#2563EB' }}
              />
            </View>
          </ThemedView>

          {/* Diagnostics */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              AUDIO ENGINE DIAGNOSTICS
            </ThemedText>
            <DiagnosticRow
              label="Engine"
              value={
                Platform.OS === 'ios'
                  ? 'AVAudioEngine (A2DP)'
                  : Platform.OS === 'android'
                    ? 'AudioRecord + LowLatency Track'
                    : 'Web Fallback'
              }
            />
            <DiagnosticRow label="Sample Rate" value={`${capabilities.sampleRate} Hz`} />
            <DiagnosticRow
              label="Hardware Buffer"
              value={`${capabilities.outputFramesPerBuffer} frames`}
            />
            <DiagnosticRow
              label="Low-Latency Flag"
              value={capabilities.hasLowLatencyFeature ? 'Supported' : 'Standard'}
            />
            <DiagnosticRow
              label="App/Route Estimate"
              value={
                latencyEstimateMs != null ? `${Math.round(latencyEstimateMs)} ms` : 'Start stream'
              }
            />
          </ThemedView>

          {/* Permissions */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              PERMISSIONS
            </ThemedText>
            <DiagnosticRow label="Microphone" value={permissions.microphone.toUpperCase()} />
            {Platform.OS === 'android' && (
              <>
                <DiagnosticRow label="Bluetooth Connect" value={permissions.bluetooth.toUpperCase()} />
                <DiagnosticRow label="Notifications" value={permissions.notifications.toUpperCase()} />
              </>
            )}
            <Pressable
              onPress={openSettings}
              style={({ pressed }) => [
                styles.settingsBtn,
                { backgroundColor: theme.background },
                pressed && { opacity: 0.8 },
              ]}>
              <ThemedText type="smallBold">Open System App Settings</ThemedText>
            </Pressable>
          </ThemedView>

          {/* Notes */}
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              BLUETOOTH & PRIVACY NOTES
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              • Uses the phone&apos;s built-in mic and streams via Bluetooth A2DP (never low-quality
              hands-free HFP).{'\n'}
              • Standard SBC/AAC Bluetooth speakers add ~100–250 ms wireless delay; aptX LL or LE
              Audio speakers achieve lower delay.{'\n'}
              • Zero audio is recorded, saved, or uploaded — samples are processed live in memory
              only.
            </ThemedText>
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
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 10,
  },
  presetButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    gap: 2,
  },
  presetTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  presetSub: {
    fontSize: 12,
    fontWeight: '500',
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
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsBtn: {
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
});
