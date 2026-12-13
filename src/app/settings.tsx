import { Slider } from '@expo/ui/community/slider';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LevelMeter } from '@/components/mic/LevelMeter';
import { OutputSelector } from '@/components/mic/OutputSelector';
import { useAudioStream } from '@/hooks/use-audio-stream';

function DiagnosticRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.diagRow}>
      <Text style={styles.diagLabel}>{label}</Text>
      <Text style={styles.diagValue}>{value}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    status,
    gain,
    level,
    peakDb,
    clipping,
    devices,
    activeDevice,
    selectedDeviceId,
    capabilities,
    latencyEstimateMs,
    noiseSuppression,
    echoCancellation,
    highPassEnabled,
    bufferPreset,
    keepAwakeEnabled,
    permissions,
    setGain,
    setNoiseSuppression,
    setEchoCancellation,
    setHighPassEnabled,
    setBufferPreset,
    setKeepAwakeEnabled,
    selectOutputDevice,
    refreshDevices,
    openSettings,
  } = useAudioStream();

  const isLive = status === 'live';

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.header,
          { paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 14 },
        ]}>
        <Text style={styles.headerTitle}>Settings</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close settings"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}>
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={18}
            tintColor="#FFFFFF"
          />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          {/* Output Speaker */}
          <OutputSelector
            devices={devices}
            activeDevice={activeDevice}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectOutputDevice}
            onRefresh={() => {
              void refreshDevices();
            }}
          />

          {/* Gain & Live Level */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>MICROPHONE GAIN</Text>
              <Pressable onPress={() => setGain(1.0)} hitSlop={8}>
                <Text style={styles.accentAction}>{gain.toFixed(2)}x • Reset</Text>
              </Pressable>
            </View>
            <LevelMeter level={level} peakDb={peakDb} clipping={clipping} isLive={isLive} />
            <Slider
              value={gain}
              minimumValue={0.2}
              maximumValue={4.0}
              step={0.05}
              minimumTrackTintColor="#A855F7"
              maximumTrackTintColor="rgba(255, 255, 255, 0.16)"
              onValueChange={setGain}
            />
          </View>

          {/* Audio Processing */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>AUDIO PROCESSING</Text>

            {capabilities.supportsNoiseSuppression && (
              <View style={styles.toggleRow}>
                <View style={styles.toggleCopy}>
                  <Text style={styles.rowTitle}>Noise Suppression</Text>
                  <Text style={styles.rowSub}>Reduces room hiss between phrases</Text>
                </View>
                <Switch
                  value={noiseSuppression}
                  onValueChange={setNoiseSuppression}
                  trackColor={{ false: 'rgba(255,255,255,0.16)', true: '#9333EA' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            )}

            {capabilities.supportsEchoCancellation && (
              <View style={styles.toggleRow}>
                <View style={styles.toggleCopy}>
                  <Text style={styles.rowTitle}>Echo Cancellation</Text>
                  <Text style={styles.rowSub}>Helps reduce speaker echo pickup</Text>
                </View>
                <Switch
                  value={echoCancellation}
                  onValueChange={setEchoCancellation}
                  trackColor={{ false: 'rgba(255,255,255,0.16)', true: '#9333EA' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            )}

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.rowTitle}>90 Hz Low-Cut Filter</Text>
                <Text style={styles.rowSub}>Cuts handling thumps and breath rumble</Text>
              </View>
              <Switch
                value={highPassEnabled}
                onValueChange={setHighPassEnabled}
                trackColor={{ false: 'rgba(255,255,255,0.16)', true: '#9333EA' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Buffer & Session */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>LATENCY & SESSION</Text>
            <View style={styles.presetRow}>
              <Pressable
                onPress={() => setBufferPreset('lowLatency')}
                style={[
                  styles.presetBtn,
                  bufferPreset === 'lowLatency' && styles.presetBtnActive,
                ]}>
                <Text style={styles.presetTitle}>Low Delay</Text>
                <Text style={styles.presetSub}>5 ms buffer</Text>
              </Pressable>
              <Pressable
                onPress={() => setBufferPreset('stable')}
                style={[
                  styles.presetBtn,
                  bufferPreset === 'stable' && styles.presetBtnActive,
                ]}>
                <Text style={styles.presetTitle}>Stable</Text>
                <Text style={styles.presetSub}>10–15 ms buffer</Text>
              </Pressable>
            </View>

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.rowTitle}>Keep Screen Awake While Live</Text>
                <Text style={styles.rowSub}>
                  Stream continues even if you lock the phone manually
                </Text>
              </View>
              <Switch
                value={keepAwakeEnabled}
                onValueChange={setKeepAwakeEnabled}
                trackColor={{ false: 'rgba(255,255,255,0.16)', true: '#9333EA' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Diagnostics */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>AUDIO ENGINE DIAGNOSTICS</Text>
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
                latencyEstimateMs != null ? `${Math.round(latencyEstimateMs)} ms` : 'Not live'
              }
            />
          </View>

          {/* Permissions */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>PERMISSIONS</Text>
            <DiagnosticRow label="Microphone" value={permissions.microphone.toUpperCase()} />
            {Platform.OS === 'android' && (
              <>
                <DiagnosticRow label="Bluetooth Connect" value={permissions.bluetooth.toUpperCase()} />
                <DiagnosticRow label="Notifications" value={permissions.notifications.toUpperCase()} />
              </>
            )}
            <Pressable
              onPress={openSettings}
              style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.75 }]}>
              <Text style={styles.settingsBtnText}>Open System App Settings</Text>
            </Pressable>
          </View>

          {/* Notes */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>BLUETOOTH & PRIVACY</Text>
            <Text style={styles.notesText}>
              • Uses your phone&apos;s built-in mic and Bluetooth A2DP for full audio clarity
              (never low-grade hands-free HFP).{'\n'}
              • Standard SBC/AAC Bluetooth speakers add ~100–250 ms wireless delay; aptX LL or LE
              Audio speakers achieve lower delay.{'\n'}
              • Audio is processed live in memory only — nothing is recorded or uploaded.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A10',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    alignItems: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 600,
    gap: 14,
  },
  card: {
    backgroundColor: '#13131C',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    gap: 12,
  },
  sectionLabel: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accentAction: {
    color: '#C084FC',
    fontSize: 13,
    fontWeight: '600',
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
  rowTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  rowSub: {
    color: 'rgba(255, 255, 255, 0.52)',
    fontSize: 13,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 10,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    gap: 2,
  },
  presetBtnActive: {
    backgroundColor: 'rgba(147, 51, 234, 0.3)',
    borderColor: '#A855F7',
  },
  presetTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  presetSub: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 12,
  },
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diagLabel: {
    color: 'rgba(255, 255, 255, 0.58)',
    fontSize: 13,
  },
  diagValue: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 12,
    fontFamily: Platform.select({ ios: 'ui-monospace', default: 'monospace' }),
    fontWeight: '600',
  },
  settingsBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  settingsBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  notesText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 13,
    lineHeight: 20,
  },
});
