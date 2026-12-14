import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

interface AmbientGlowProps {
  isLive: boolean;
  isMuted: boolean;
  level: number;
}

export function AmbientGlow({ isLive, isMuted, level }: AmbientGlowProps) {
  const intensity = useSharedValue(0.68);
  const hotspotOpacity = useSharedValue(0.35);

  useEffect(() => {
    if (isLive && !isMuted) {
      const clamped = Math.min(Math.max(level, 0), 1);
      intensity.value = withSpring(0.84 + clamped * 0.16, { damping: 18, stiffness: 170 });
      hotspotOpacity.value = withSpring(0.55 + clamped * 0.38, { damping: 16, stiffness: 180 });
    } else if (isLive && isMuted) {
      intensity.value = withTiming(0.58, { duration: 240 });
      hotspotOpacity.value = withTiming(0.22, { duration: 240 });
    } else {
      intensity.value = withTiming(0.72, { duration: 360 });
      hotspotOpacity.value = withTiming(0.36, { duration: 360 });
    }
  }, [hotspotOpacity, intensity, isLive, isMuted, level]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: intensity.value,
  }));

  const hotspotStyle = useAnimatedStyle(() => ({
    opacity: hotspotOpacity.value,
  }));

  const active = isLive && !isMuted;

  return (
    <View pointerEvents="none" style={styles.container}>
      {/* Tall purple-to-crimson atmospheric bloom */}
      <Animated.View
        style={[
          styles.layer,
          {
            backgroundImage: [
              {
                type: 'radial-gradient',
                shape: 'ellipse',
                size: 'farthest-corner',
                position: { bottom: '0%', left: '50%' },
                colorStops: [
                  {
                    color: active ? 'rgba(239, 68, 68, 0.92)' : 'rgba(225, 29, 72, 0.72)',
                    positions: ['0%'],
                  },
                  {
                    color: active ? 'rgba(190, 24, 93, 0.78)' : 'rgba(147, 51, 234, 0.62)',
                    positions: ['24%'],
                  },
                  {
                    color: 'rgba(107, 33, 168, 0.42)',
                    positions: ['46%'],
                  },
                  {
                    color: 'rgba(46, 16, 101, 0.14)',
                    positions: ['68%'],
                  },
                  {
                    color: 'rgba(4, 4, 7, 0)',
                    positions: ['88%'],
                  },
                ],
              },
            ],
          },
          glowStyle,
        ]}
      />

      {/* Luminous warm bounce light right behind the bottom orb */}
      <Animated.View
        style={[
          styles.layer,
          {
            backgroundImage: [
              {
                type: 'radial-gradient',
                shape: 'circle',
                size: 'closest-side',
                position: { bottom: '2%', left: '50%' },
                colorStops: [
                  {
                    color: active ? 'rgba(255, 228, 230, 0.85)' : 'rgba(253, 164, 175, 0.48)',
                    positions: ['0%'],
                  },
                  {
                    color: active ? 'rgba(251, 113, 133, 0.55)' : 'rgba(192, 38, 211, 0.25)',
                    positions: ['40%'],
                  },
                  {
                    color: 'rgba(4, 4, 7, 0)',
                    positions: ['100%'],
                  },
                ],
              },
            ],
          },
          hotspotStyle,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#040407',
  },
  layer: {
    ...StyleSheet.absoluteFill,
  },
});
