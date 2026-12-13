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
  const intensity = useSharedValue(0.42);

  useEffect(() => {
    if (isLive && !isMuted) {
      intensity.value = withSpring(0.78 + Math.min(level, 1) * 0.22, {
        damping: 18,
        stiffness: 180,
      });
    } else if (isLive && isMuted) {
      intensity.value = withTiming(0.45, { duration: 220 });
    } else {
      intensity.value = withTiming(0.44, { duration: 350 });
    }
  }, [intensity, isLive, isMuted, level]);

  const glowStyle = useAnimatedStyle(() => ({
    opacity: intensity.value,
  }));

  const isActiveColor = isLive && !isMuted;

  return (
    <View pointerEvents="none" style={styles.container}>
      <Animated.View
        style={[
          styles.glowLayer,
          {
            backgroundImage: [
              {
                type: 'radial-gradient',
                shape: 'circle',
                size: 'farthest-corner',
                position: { bottom: '5%', left: '50%' },
                colorStops: [
                  {
                    color: isActiveColor
                      ? 'rgba(251, 113, 133, 0.95)'
                      : 'rgba(168, 85, 247, 0.85)',
                    positions: ['0%'],
                  },
                  {
                    color: isActiveColor
                      ? 'rgba(225, 29, 72, 0.68)'
                      : 'rgba(124, 58, 237, 0.58)',
                    positions: ['26%'],
                  },
                  {
                    color: 'rgba(88, 28, 135, 0.34)',
                    positions: ['52%'],
                  },
                  {
                    color: 'rgba(30, 16, 53, 0.08)',
                    positions: ['78%'],
                  },
                  {
                    color: 'rgba(5, 5, 10, 0)',
                    positions: ['100%'],
                  },
                ],
              },
            ],
          },
          glowStyle,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#05050A',
  },
  glowLayer: {
    ...StyleSheet.absoluteFill,
  },
});
