import { SymbolView } from 'expo-symbols';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { RoutePickerView, type OutputDevice } from '@/native/MicPassthrough';

interface BluetoothPromptModalProps {
  visible: boolean;
  hasBluetoothConnected: boolean;
  activeDevice: OutputDevice | null;
  onConnectBluetoothAndroid: () => void;
  onRefreshDevices: () => void;
  onStartNow: () => void;
  onClose: () => void;
}

export function BluetoothPromptModal({
  visible,
  hasBluetoothConnected,
  activeDevice,
  onConnectBluetoothAndroid,
  onRefreshDevices,
  onStartNow,
  onClose,
}: BluetoothPromptModalProps) {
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
          <View style={styles.iconCircle}>
            <SymbolView
              name={
                hasBluetoothConnected
                  ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check' }
                  : { ios: 'dot.radiowaves.left.and.right', android: 'bluetooth_searching', web: 'bluetooth' }
              }
              size={30}
              tintColor={hasBluetoothConnected ? '#22C55E' : '#A78BFA'}
            />
          </View>

          <Text style={styles.title}>
            {hasBluetoothConnected
              ? 'Speaker Connected'
              : 'Connect a Bluetooth Speaker'}
          </Text>

          <Text style={styles.body}>
            {hasBluetoothConnected
              ? `Ready to stream your voice to ${activeDevice?.name ?? 'your Bluetooth speaker'}.`
              : 'For clear wireless audio without feedback squeal, connect your Bluetooth speaker before going live.'}
          </Text>

          {!hasBluetoothConnected && Platform.OS === 'ios' && (
            <View style={styles.iosPickerCard}>
              <View style={styles.iosPickerCopy}>
                <Text style={styles.iosPickerTitle}>Choose Audio Output</Text>
                <Text style={styles.iosPickerSub}>
                  Tap the icon to pick a Bluetooth or AirPlay speaker
                </Text>
              </View>
              <RoutePickerView
                style={styles.routePicker}
                tintColor="#FFFFFF"
                activeTintColor="#A78BFA"
              />
            </View>
          )}

          {hasBluetoothConnected ? (
            <Pressable
              onPress={onStartNow}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: '#16A34A' },
                pressed && styles.pressed,
              ]}>
              <Text style={styles.primaryText}>Go Live Now</Text>
            </Pressable>
          ) : (
            <>
              {Platform.OS === 'android' ? (
                <Pressable
                  onPress={onConnectBluetoothAndroid}
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>Open Bluetooth Settings</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={onRefreshDevices}
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>Check Connection Again</Text>
                </Pressable>
              )}

              <Pressable
                onPress={onStartNow}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
                <Text style={styles.secondaryText}>Use Phone Speaker Anyway</Text>
              </Pressable>

              <Text style={styles.caution}>
                Phone speaker mode can cause feedback if volume is high.
              </Text>
            </>
          )}

          <Pressable onPress={onClose} hitSlop={10} style={styles.cancelWrap}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  sheet: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#12121A',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(167, 139, 250, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  iosPickerCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
    gap: 12,
  },
  iosPickerCopy: {
    flex: 1,
    gap: 2,
  },
  iosPickerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  iosPickerSub: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
  },
  routePicker: {
    width: 40,
    height: 40,
  },
  primaryButton: {
    width: '100%',
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
  },
  secondaryText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 14,
    fontWeight: '600',
  },
  caution: {
    color: 'rgba(251, 191, 36, 0.85)',
    fontSize: 12,
    textAlign: 'center',
  },
  cancelWrap: {
    paddingVertical: 6,
    marginTop: 2,
  },
  cancelText: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});
