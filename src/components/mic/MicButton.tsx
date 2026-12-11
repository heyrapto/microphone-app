import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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
  disabled?: boolean;
  onPress: () => void;
}

export function MicButton({ status, level, disabled = false, onPress }: MicButtonProps) {
  const isLive = status === 'live';
  const isConnecting = status === 'connecting';

  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0);

  useEffect(() => {
    if (isLive) {
      const targetScale = 1.08 + Math.min(level, 1) * 0.28;
      pulseScale.value = withSpring(targetScale, { damping: 14, stiffness: 220 });
      pulseOpacity.value = withTiming(0.24 + Math.min(level, 1) * 0.35, { duration: 70 });
    } else {
      pulseScale.value = withTiming(1, { duration: 180 });
      pulseOpacity.value = withTiming(0, { duration: 180 });
    }
  }, [isLive, level, pulseOpacity, pulseScale]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const bgColor = isLive ? '#DC2626' : isConnecting ? '#D97706' : '#16A34A';
  const ringColor = isLive ? '#EF4444' : '#22C55E';

  const handlePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(
        isLive ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium
      ).catch(() => {});
    }
    onPress();
  };

  return (
    <View style={styles.wrapper}>
      <Animated.View
        pointerEvents="none"
        style={[styles.pulseRing, { backgroundColor: ringColor }, pulseStyle]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isLive ? 'Stop microphone streaming' : 'Start microphone streaming'}
        accessibilityState={{ busy: isConnecting, disabled }}
        disabled={disabled}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: bgColor },
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}>
        <SymbolView
          name={
            isLive
              ? { ios: 'stop.fill', android: 'stop', web: 'stop' }
              : { ios: 'mic.fill', android: 'mic', web: 'mic' }
          }
          size={44}
          tintColor="#FFFFFF"
        />
        <Text style={styles.buttonLabel}>
          {isConnecting ? 'CONNECTING' : isLive ? 'TAP TO STOP' : 'TAP TO SPEAK'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 204,
    width: 204,
    alignSelf: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 172,
    height: 172,
    borderRadius: 86,
  },
  button: {
    width: 168,
    height: 168,
    borderRadius: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 8,
  },
  pressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.92,
  },
  disabled: {
    opacity: 0.5,
  },
  buttonLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
});
