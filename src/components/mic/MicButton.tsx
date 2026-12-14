import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { PassthroughStatus } from '@/native/MicPassthrough';

interface MicButtonProps {
  status: PassthroughStatus;
  level: number;
  isMuted?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export function MicButton({
  status,
  level,
  isMuted = false,
  disabled = false,
  onPress,
}: MicButtonProps) {
  const isLive = status === 'live';
  const isConnecting = status === 'connecting';

  const outerScale = useSharedValue(1);
  const midScale = useSharedValue(1);
  const innerScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0.24);

  useEffect(() => {
    if (isLive && !isMuted) {
      const clamped = Math.min(Math.max(level, 0), 1);
      outerScale.value = withSpring(1.16 + clamped * 0.4, { damping: 14, stiffness: 190 });
      midScale.value = withSpring(1.09 + clamped * 0.25, { damping: 15, stiffness: 205 });
      innerScale.value = withSpring(1.03 + clamped * 0.14, { damping: 16, stiffness: 220 });
      ringOpacity.value = withTiming(0.28 + clamped * 0.36, { duration: 75 });
    } else if (isLive && isMuted) {
      outerScale.value = withTiming(1.06, { duration: 200 });
      midScale.value = withTiming(1.03, { duration: 200 });
      innerScale.value = withTiming(1.0, { duration: 200 });
      ringOpacity.value = withTiming(0.14, { duration: 200 });
    } else {
      outerScale.value = withTiming(1.04, { duration: 280 });
      midScale.value = withTiming(1.02, { duration: 280 });
      innerScale.value = withTiming(1.0, { duration: 280 });
      ringOpacity.value = withTiming(0.2, { duration: 280 });
    }
  }, [innerScale, isLive, isMuted, level, midScale, outerScale, ringOpacity]);

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: outerScale.value }],
    opacity: ringOpacity.value * 0.55,
  }));

  const midRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: midScale.value }],
    opacity: ringOpacity.value * 0.8,
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: innerScale.value }],
    opacity: ringOpacity.value,
  }));

  const handlePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(
        isLive ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium
      ).catch(() => {});
    }
    onPress();
  };

  const orbGradient =
    isLive && isMuted
      ? [
          {
            type: 'linear-gradient' as const,
            direction: '165deg',
            colorStops: [
              { color: '#64748B', positions: ['0%'] },
              { color: '#334155', positions: ['55%'] },
              { color: '#1E293B', positions: ['100%'] },
            ],
          },
        ]
      : [
          {
            type: 'linear-gradient' as const,
            direction: '165deg',
            colorStops: [
              { color: '#6366F1', positions: ['0%'] },
              { color: '#A855F7', positions: ['42%'] },
              { color: '#EC4899', positions: ['74%'] },
              { color: '#FDA4AF', positions: ['100%'] },
            ],
          },
        ];

  return (
    <View style={styles.wrapper}>
      <Animated.View pointerEvents="none" style={[styles.haloOuter, outerRingStyle]} />
      <Animated.View pointerEvents="none" style={[styles.haloMid, midRingStyle]} />
      <Animated.View pointerEvents="none" style={[styles.haloInner, innerRingStyle]} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isLive ? 'Stop live microphone' : 'Start live microphone'}
        accessibilityState={{ busy: isConnecting, disabled }}
        disabled={disabled}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.orbPressable,
          { backgroundImage: orbGradient },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}>
        {/* Subtle bottom light reflection inside the glass sphere */}
        <View
          pointerEvents="none"
          style={[
            styles.innerBounce,
            {
              backgroundImage: [
                {
                  type: 'radial-gradient',
                  shape: 'circle',
                  size: 'closest-side',
                  position: { bottom: '6%', left: '50%' },
                  colorStops: [
                    { color: 'rgba(255, 241, 242, 0.72)', positions: ['0%'] },
                    { color: 'rgba(251, 113, 133, 0.15)', positions: ['55%'] },
                    { color: 'rgba(255, 255, 255, 0)', positions: ['100%'] },
                  ],
                },
              ],
            },
          ]}
        />

        <SymbolView
          name={
            isLive && isMuted
              ? { ios: 'mic.slash.fill', android: 'mic_off', web: 'mic_off' }
              : { ios: 'mic.fill', android: 'mic', web: 'mic' }
          }
          size={32}
          tintColor="#FFFFFF"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloOuter: {
    position: 'absolute',
    width: 142,
    height: 142,
    borderRadius: 71,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  haloMid: {
    position: 'absolute',
    width: 122,
    height: 122,
    borderRadius: 61,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.32)',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  haloInner: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.42)',
    backgroundColor: 'rgba(244, 114, 182, 0.16)',
  },
  orbPressable: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#8B5CF6',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0px 8px 28px rgba(244, 63, 94, 0.55)',
    elevation: 12,
  },
  innerBounce: {
    ...StyleSheet.absoluteFill,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
