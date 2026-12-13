import { Slider } from '@expo/ui/community/slider';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { LevelMeter } from '@/components/mic/LevelMeter';

interface GainSheetModalProps {
  visible: boolean;
  gain: number;
  level: number;
  peakDb: number;
  clipping: boolean;
  isLive: boolean;
  onChangeGain: (value: number) => void;
  onClose: () => void;
}

export function GainSheetModal({
  visible,
  gain,
  level,
  peakDb,
  clipping,
  isLive,
  onChangeGain,
  onClose,
}: GainSheetModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.title}>Microphone Gain</Text>
            <Pressable onPress={() => onChangeGain(1.0)} hitSlop={8}>
              <Text style={styles.resetText}>{gain.toFixed(2)}x • Reset</Text>
            </Pressable>
          </View>

          <LevelMeter level={level} peakDb={peakDb} clipping={clipping} isLive={isLive} />

          <View style={styles.sliderWrap}>
            <Slider
              value={gain}
              minimumValue={0.2}
              maximumValue={4.0}
              step={0.05}
              minimumTrackTintColor="#A855F7"
              maximumTrackTintColor="rgba(255, 255, 255, 0.16)"
              onValueChange={onChangeGain}
            />
            <View style={styles.scaleRow}>
              <Text style={styles.scaleLabel}>0.2x</Text>
              <Text style={styles.scaleLabel}>1.0x</Text>
              <Text style={styles.scaleLabel}>2.5x</Text>
              <Text style={styles.scaleLabel}>4.0x</Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.85 }]}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: '#12121A',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 22,
    gap: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  resetText: {
    color: '#C084FC',
    fontSize: 14,
    fontWeight: '600',
  },
  sliderWrap: {
    gap: 6,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  scaleLabel: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 11,
    fontWeight: '600',
  },
  doneBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
  },
  doneText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
