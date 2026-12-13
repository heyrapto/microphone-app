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
  const ringOpacity = useSharedValue(0.2);

  useEffect(() => {
    if (isLive && !isMuted) {
      const clamped = Math.min(Math.max(level, 0), 1);
      outerScale.value = withSpring(1.18 + clamped * 0.42, { damping: 14, stiffness: 200 });
      midScale.value = withSpring(1.08 + clamped * 0.24, { damping: 16, stiffness: 220 });
      ringOpacity.value = withTiming(0.28 + clamped * 0.35, { duration: 75 });
    } else if (isLive && isMuted) {
      outerScale.value = withTiming(1.08, { duration: 200 });
      midScale.value = withTiming(1.04, { duration: 200 });
      ringOpacity.value = withTiming(0.16, { duration: 200 });
    } else {
      outerScale.value = withTiming(1.04, { duration: 260 });
      midScale.value = withTiming(1.0, { duration: 260 });
      ringOpacity.value = withTiming(0.14, { duration: 260 });
    }
  }, [isLive, isMuted, level, midScale, outerScale, ringOpacity]);

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: outerScale.value }],
    opacity: ringOpacity.value * 0.65,
  }));

  const midRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: midScale.value }],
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
            direction: '135deg',
            colorStops: [
              { color: '#475569', positions: ['0%'] },
              { color: '#1E293B', positions: ['100%'] },
            ],
          },
        ]
      : isLive || isConnecting
        ? [
            {
              type: 'linear-gradient' as const,
              direction: '135deg',
              colorStops: [
                { color: '#818CF8', positions: ['0%'] },
                { color: '#C026D3', positions: ['45%'] },
                { color: '#FB7185', positions: ['100%'] },
              ],
            },
          ]
        : [
            {
              type: 'linear-gradient' as const,
              direction: '135deg',
              colorStops: [
                { color: '#60A5FA', positions: ['0%'] },
                { color: '#8B5CF6', positions: ['48%'] },
                { color: '#EC4899', positions: ['100%'] },
              ],
            },
          ];

  return (
    <View style={styles.wrapper}>
      <Animated.View pointerEvents="none" style={[styles.haloOuter, outerRingStyle]} />
      <Animated.View pointerEvents="none" style={[styles.haloMid, midRingStyle]} />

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
        <SymbolView
          name={
            isLive && isMuted
              ? { ios: 'mic.slash.fill', android: 'mic_off', web: 'mic_off' }
              : { ios: 'mic.fill', android: 'mic', web: 'mic' }
          }
          size={34}
          tintColor="#FFFFFF"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloOuter: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
  },
  haloMid: {
    position: 'absolute',
    width: 106,
    height: 106,
    borderRadius: 53,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.42)',
    backgroundColor: 'rgba(192, 38, 211, 0.22)',
  },
  orbPressable: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#7C3AED',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 24px rgba(236, 72, 153, 0.5)',
    elevation: 10,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
