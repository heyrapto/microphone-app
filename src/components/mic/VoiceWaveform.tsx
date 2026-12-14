import { useEffect } from 'react';
import { Platform, StyleSheet, UIManager, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const HAS_NATIVE_SVG =
  Platform.OS === 'web' || UIManager.getViewManagerConfig('RNSVGSvgView') != null;

interface VoiceWaveformProps {
  isLive: boolean;
  isMuted: boolean;
  level: number;
}

interface RibbonConfig {
  index: number;
  twist: number;
  ampScale: number;
  opacity: number;
  strokeWidth: number;
}

const RIBBON_COUNT = 22;
const RIBBONS: RibbonConfig[] = Array.from({ length: RIBBON_COUNT }, (_, i) => {
  const s = i / (RIBBON_COUNT - 1);
  const centerDist = Math.abs(s - 0.5) * 2; // 0 in middle, 1 at edges
  return {
    index: i,
    twist: (s - 0.5) * 1.75,
    ampScale: 0.72 + (1 - centerDist) * 0.36,
    opacity: 0.16 + (1 - centerDist * 0.75) * 0.44,
    strokeWidth: centerDist < 0.25 ? 1.35 : 0.9,
  };
});

const SAMPLES = 36;

function buildSmoothRibbonPath(
  width: number,
  height: number,
  phase: number,
  amp: number,
  ribbon: RibbonConfig
): string {
  'worklet';
  const midY = height * 0.5;
  const phaseA = phase + ribbon.twist * 1.45;
  const phaseB = -phase * 1.25 + ribbon.twist * 2.15;

  let prevX = 0;
  let prevY = midY;
  let d = `M0,${midY.toFixed(1)}`;

  for (let i = 1; i <= SAMPLES; i++) {
    const u = i / SAMPLES;
    const x = u * width;
    // Smooth tapered envelope at edges so ribbons emerge from zero cleanly
    const sinEnv = Math.sin(u * Math.PI);
    const env = sinEnv * Math.sqrt(sinEnv);

    const primary =
      Math.sin(u * Math.PI * 3.3 + phaseA) *
      Math.cos(u * Math.PI * 1.65 + ribbon.twist * 0.9);
    const secondary = 0.44 * Math.sin(u * Math.PI * 5.8 + phaseB);
    const y = midY + amp * ribbon.ampScale * env * (primary + secondary);

    if (i === 1) {
      d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
    } else {
      const midX = (prevX + x) * 0.5;
      const midPtY = (prevY + y) * 0.5;
      d += ` Q${prevX.toFixed(1)},${prevY.toFixed(1)} ${midX.toFixed(1)},${midPtY.toFixed(1)}`;
      if (i === SAMPLES) {
        d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
      }
    }
    prevX = x;
    prevY = y;
  }

  return d;
}

function SvgWaveRibbon({
  width,
  height,
  phase,
  amplitude,
  ribbon,
  gradientId,
}: {
  width: number;
  height: number;
  phase: SharedValue<number>;
  amplitude: SharedValue<number>;
  ribbon: RibbonConfig;
  gradientId: string;
}) {
  const animatedProps = useAnimatedProps(() => ({
    d: buildSmoothRibbonPath(width, height, phase.value, amplitude.value, ribbon),
  }));

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      fill="none"
      stroke={`url(#${gradientId})`}
      strokeWidth={ribbon.strokeWidth}
      strokeOpacity={ribbon.opacity}
      strokeLinecap="round"
    />
  );
}

// Graceful fallback for outdated dev binaries compiled before react-native-svg
const FALLBACK_BARS = Array.from({ length: 34 }, (_, i) => {
  const u = i / 33;
  return { index: i, u, env: Math.pow(Math.sin(u * Math.PI), 1.4) };
});

function FallbackBar({
  bar,
  phase,
  amplitude,
}: {
  bar: (typeof FALLBACK_BARS)[number];
  phase: SharedValue<number>;
  amplitude: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const wave = Math.sin(phase.value + bar.u * Math.PI * 3.5);
    return {
      height: 8 + amplitude.value * bar.env * (0.4 + 0.6 * Math.abs(wave)),
      transform: [{ translateY: wave * amplitude.value * bar.env * 0.18 }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.fallbackBar,
        { opacity: 0.28 + bar.env * 0.65 },
        style,
      ]}
    />
  );
}

export function VoiceWaveform({ isLive, isMuted, level }: VoiceWaveformProps) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth, 560);
  const height = 172;

  const phase = useSharedValue(0);
  const amplitude = useSharedValue(22);

  useEffect(() => {
    phase.value = withRepeat(
      withTiming(Math.PI * 2, {
        duration: 4600,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [phase]);

  useEffect(() => {
    if (!isLive) {
      amplitude.value = withTiming(24, { duration: 420 });
    } else if (isMuted) {
      amplitude.value = withTiming(5, { duration: 200 });
    } else {
      const target = 28 + Math.min(Math.max(level, 0), 1) * 48;
      amplitude.value = withSpring(target, { damping: 13, stiffness: 200 });
    }
  }, [amplitude, isLive, isMuted, level]);

  if (!HAS_NATIVE_SVG) {
    return (
      <View style={[styles.fallbackRow, { width, height }]}>
        {FALLBACK_BARS.map((bar) => (
          <FallbackBar key={bar.index} bar={bar} phase={phase} amplitude={amplitude} />
        ))}
      </View>
    );
  }

  const gradientId = isLive && !isMuted ? 'auroraLive' : 'auroraIdle';

  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="auroraIdle" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.65" />
            <Stop offset="32%" stopColor="#A78BFA" stopOpacity="0.95" />
            <Stop offset="68%" stopColor="#C084FC" stopOpacity="0.95" />
            <Stop offset="100%" stopColor="#F472B6" stopOpacity="0.6" />
          </LinearGradient>
          <LinearGradient id="auroraLive" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#67E8F9" stopOpacity="0.8" />
            <Stop offset="35%" stopColor="#C084FC" stopOpacity="1" />
            <Stop offset="70%" stopColor="#E879F9" stopOpacity="1" />
            <Stop offset="100%" stopColor="#FB7185" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        {RIBBONS.map((ribbon) => (
          <SvgWaveRibbon
            key={ribbon.index}
            width={width}
            height={height}
            phase={phase}
            amplitude={amplitude}
            ribbon={ribbon}
            gradientId={gradientId}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  fallbackBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: '#C084FC',
  },
});
