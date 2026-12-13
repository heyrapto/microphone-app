import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

interface VoiceWaveformProps {
  isLive: boolean;
  isMuted: boolean;
  level: number;
}

const BAR_COUNT = 38;
const BARS = Array.from({ length: BAR_COUNT }, (_, i) => {
  const u = i / (BAR_COUNT - 1);
  // Smooth bell envelope so edges taper naturally
  const envelope = Math.pow(Math.sin(u * Math.PI), 1.35);
  return {
    index: i,
    u,
    envelope,
    phaseOffset: u * Math.PI * 3.2,
    harmonicOffset: u * Math.PI * 5.8,
  };
});

function WaveFilament({
  bar,
  phase,
  amplitude,
  color,
  isSecondary = false,
}: {
  bar: (typeof BARS)[number];
  phase: SharedValue<number>;
  amplitude: SharedValue<number>;
  color: string;
  isSecondary?: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const wave1 = Math.sin(phase.value + bar.phaseOffset);
    const wave2 = 0.45 * Math.sin(-phase.value * 1.35 + bar.harmonicOffset);
    const energy = 0.35 + 0.65 * Math.abs(wave1 + wave2) / 1.45;
    const baseHeight = isSecondary ? 6 : 8;
    const height = baseHeight + amplitude.value * bar.envelope * energy * (isSecondary ? 0.85 : 1);
    const translateY =
      (isSecondary ? -1 : 1) * wave1 * amplitude.value * bar.envelope * 0.22;

    return {
      height,
      transform: [{ translateY }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.filament,
        {
          backgroundColor: color,
          opacity: (0.28 + bar.envelope * 0.7) * (isSecondary ? 0.45 : 0.95),
        },
        style,
      ]}
    />
  );
}

export function VoiceWaveform({ isLive, isMuted, level }: VoiceWaveformProps) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth - 24, 520);

  const phase = useSharedValue(0);
  const amplitude = useSharedValue(22);

  useEffect(() => {
    phase.value = withRepeat(
      withTiming(Math.PI * 2, {
        duration: 3400,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [phase]);

  useEffect(() => {
    if (!isLive) {
      amplitude.value = withTiming(24, { duration: 400 });
    } else if (isMuted) {
      amplitude.value = withTiming(6, { duration: 200 });
    } else {
      const target = 28 + Math.min(Math.max(level, 0), 1) * 96;
      amplitude.value = withSpring(target, { damping: 12, stiffness: 210 });
    }
  }, [amplitude, isLive, isMuted, level]);

  const getFilamentColor = (u: number, secondary: boolean): string => {
    if (isLive && !isMuted) {
      if (u < 0.28) return secondary ? '#67E8F9' : '#38BDF8';
      if (u < 0.65) return secondary ? '#C084FC' : '#A855F7';
      return secondary ? '#FB7185' : '#F472B6';
    }
    if (u < 0.3) return secondary ? '#38BDF8' : '#67E8F9';
    if (u < 0.7) return secondary ? '#818CF8' : '#A78BFA';
    return secondary ? '#C084FC' : '#E879F9';
  };

  return (
    <View style={[styles.container, { width }]}>
      <View style={styles.layer}>
        {BARS.map((bar) => (
          <WaveFilament
            key={`sec-${bar.index}`}
            bar={bar}
            phase={phase}
            amplitude={amplitude}
            color={getFilamentColor(bar.u, true)}
            isSecondary
          />
        ))}
      </View>
      <View style={[styles.layer, StyleSheet.absoluteFill]}>
        {BARS.map((bar) => (
          <WaveFilament
            key={`pri-${bar.index}`}
            bar={bar}
            phase={phase}
            amplitude={amplitude}
            color={getFilamentColor(bar.u, false)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 160,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  layer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    height: '100%',
    paddingHorizontal: 8,
  },
  filament: {
    width: 3,
    borderRadius: 2,
  },
});
