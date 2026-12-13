import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { RoutePickerView, type OutputDevice } from '@/native/MicPassthrough';

interface OutputSelectorProps {
  devices: OutputDevice[];
  activeDevice: OutputDevice | null;
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onRefresh: () => void;
}

function formatDeviceType(type: OutputDevice['type']): string {
  switch (type) {
    case 'bluetooth_a2dp':
      return 'Bluetooth A2DP';
    case 'ble_headset':
    case 'ble_speaker':
    case 'ble_broadcast':
      return 'Bluetooth LE Audio';
    case 'airplay':
      return 'AirPlay';
    case 'wired':
      return 'Wired Headphones';
    case 'usb':
      return 'USB Audio';
    case 'speaker':
      return 'Phone Speaker';
    case 'earpiece':
      return 'Earpiece';
    default:
      return 'Audio Output';
  }
}

export function OutputSelector({
  devices,
  activeDevice,
  selectedDeviceId,
  onSelectDevice,
  onRefresh,
}: OutputSelectorProps) {
  if (Platform.OS === 'ios') {
    const isUsingPhoneSpeaker = activeDevice?.type === 'speaker';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.sectionLabel}>OUTPUT SPEAKER</Text>
          <Pressable onPress={onRefresh} hitSlop={8}>
            <Text style={styles.refreshLink}>Refresh</Text>
          </Pressable>
        </View>

        <View style={styles.iosRouteBox}>
          <View style={styles.rowLeft}>
            <SymbolView
              name={
                activeDevice?.isBluetooth
                  ? { ios: 'dot.radiowaves.left.and.right', android: 'bluetooth_audio' }
                  : { ios: 'hifispeaker.fill', android: 'speaker' }
              }
              size={22}
              tintColor={activeDevice?.isBluetooth ? '#A855F7' : '#FFFFFF'}
            />
            <View style={styles.deviceTextCol}>
              <Text style={styles.deviceTitle} numberOfLines={1}>
                {activeDevice?.name ?? 'System Default Output'}
              </Text>
              <Text style={styles.deviceSub}>
                {activeDevice ? formatDeviceType(activeDevice.type) : 'Tap picker to select Bluetooth'}
              </Text>
            </View>
          </View>
          <View style={styles.routePickerWrap}>
            <RoutePickerView
              style={styles.routePicker}
              tintColor="#FFFFFF"
              activeTintColor="#A855F7"
            />
          </View>
        </View>

        <View style={styles.iosQuickRow}>
          <Pressable
            onPress={() => onSelectDevice('auto')}
            style={[
              styles.quickPill,
              !isUsingPhoneSpeaker && styles.quickPillActive,
            ]}>
            <Text style={styles.quickPillText}>Bluetooth / Auto</Text>
          </Pressable>
          <Pressable
            onPress={() => onSelectDevice('speaker')}
            style={[
              styles.quickPill,
              isUsingPhoneSpeaker && styles.quickPillActive,
            ]}>
            <Text style={styles.quickPillText}>Phone Speaker</Text>
          </Pressable>
        </View>

        <Text style={styles.iosHint}>
          Tap the AirPlay/Bluetooth icon above to connect or switch Bluetooth speakers.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.sectionLabel}>OUTPUT SPEAKER</Text>
        <Pressable onPress={onRefresh} hitSlop={8}>
          <Text style={styles.refreshLink}>Refresh</Text>
        </Pressable>
      </View>

      <View style={styles.deviceList}>
        <Pressable
          onPress={() => onSelectDevice('auto')}
          style={[
            styles.deviceRow,
            selectedDeviceId === 'auto' && styles.deviceRowSelected,
          ]}>
          <View style={styles.rowLeft}>
            <SymbolView
              name={{ ios: 'sparkles', android: 'bluetooth_connected', web: 'bluetooth' }}
              size={20}
              tintColor={selectedDeviceId === 'auto' ? '#C084FC' : 'rgba(255,255,255,0.6)'}
            />
            <View style={styles.deviceTextCol}>
              <Text style={styles.deviceTitle}>Auto (Prefer Bluetooth)</Text>
              <Text style={styles.deviceSub}>
                {activeDevice ? `Active: ${activeDevice.name}` : 'Selects connected speaker'}
              </Text>
            </View>
          </View>
          {selectedDeviceId === 'auto' && <View style={styles.activeDot} />}
        </Pressable>

        {devices.map((device) => {
          const isSelected =
            selectedDeviceId === device.id ||
            (selectedDeviceId !== 'auto' && device.isActive);

          return (
            <Pressable
              key={device.id}
              onPress={() => onSelectDevice(device.id)}
              style={[styles.deviceRow, isSelected && styles.deviceRowSelected]}>
              <View style={styles.rowLeft}>
                <SymbolView
                  name={
                    device.isBluetooth
                      ? { ios: 'dot.radiowaves.left.and.right', android: 'bluetooth_audio', web: 'bluetooth' }
                      : device.type === 'wired' || device.type === 'usb'
                        ? { ios: 'headphones', android: 'headphones', web: 'headphones' }
                        : { ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'speaker' }
                  }
                  size={20}
                  tintColor={device.isBluetooth ? '#C084FC' : 'rgba(255,255,255,0.6)'}
                />
                <View style={styles.deviceTextCol}>
                  <Text style={styles.deviceTitle} numberOfLines={1}>
                    {device.name}
                  </Text>
                  <Text style={styles.deviceSub}>
                    {formatDeviceType(device.type)}
                    {device.isActive ? ' • Active' : ''}
                  </Text>
                </View>
              </View>
              {isSelected && <View style={styles.activeDot} />}
            </Pressable>
          );
        })}

        {devices.length === 0 && (
          <Text style={styles.iosHint}>
            No audio output devices found. Pair a Bluetooth speaker in system settings, then tap
            Refresh.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#13131C',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  refreshLink: {
    color: '#C084FC',
    fontSize: 13,
    fontWeight: '600',
  },
  deviceList: {
    gap: 8,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  deviceRowSelected: {
    backgroundColor: 'rgba(147, 51, 234, 0.22)',
    borderColor: '#A855F7',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  deviceTextCol: {
    flex: 1,
    gap: 2,
  },
  deviceTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  deviceSub: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 12,
  },
  activeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#A855F7',
    marginLeft: 8,
  },
  iosRouteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  routePickerWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routePicker: {
    width: 40,
    height: 40,
  },
  iosQuickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  quickPillActive: {
    backgroundColor: 'rgba(147, 51, 234, 0.3)',
    borderColor: '#A855F7',
  },
  quickPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  iosHint: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    lineHeight: 16,
  },
});
