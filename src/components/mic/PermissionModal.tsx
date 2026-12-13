import { SymbolView } from 'expo-symbols';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

interface PermissionModalProps {
  visible: boolean;
  permanentlyDenied: boolean;
  onRequest: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function PermissionModal({
  visible,
  permanentlyDenied,
  onRequest,
  onOpenSettings,
  onClose,
}: PermissionModalProps) {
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
              name={{ ios: 'mic.fill', android: 'mic', web: 'mic' }}
              size={28}
              tintColor="#F472B6"
            />
          </View>

          <Text style={styles.title}>Microphone Access Required</Text>
          <Text style={styles.body}>
            {permanentlyDenied
              ? 'Microphone access was denied. Enable it in System Settings so Live Mic can stream your voice to your speaker.'
              : 'Live Mic needs microphone access to capture your voice in real time. Audio is never saved or uploaded.'}
          </Text>

          <Pressable
            onPress={permanentlyDenied ? onOpenSettings : onRequest}
            style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.85 }]}>
            <Text style={styles.primaryText}>
              {permanentlyDenied ? 'Open System Settings' : 'Allow Microphone'}
            </Text>
          </Pressable>

          <Pressable onPress={onClose} hitSlop={10} style={styles.cancelWrap}>
            <Text style={styles.cancelText}>Not Now</Text>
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
    maxWidth: 380,
    backgroundColor: '#12121A',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(244, 114, 182, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(244, 114, 182, 0.28)',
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
  cancelWrap: {
    paddingVertical: 6,
  },
  cancelText: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 14,
    fontWeight: '600',
  },
});
