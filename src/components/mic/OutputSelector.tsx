import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';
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
  const theme = useTheme();

  if (Platform.OS === 'ios') {
    const isUsingPhoneSpeaker = activeDevice?.type === 'speaker';

    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.cardHeader}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            OUTPUT SPEAKER
          </ThemedText>
          <Pressable onPress={onRefresh} hitSlop={8}>
            <ThemedText type="small" style={styles.refreshLink}>
              Refresh
            </ThemedText>
          </Pressable>
        </View>

        <View style={[styles.iosRouteBox, { backgroundColor: theme.background }]}>
          <View style={styles.rowLeft}>
            <SymbolView
              name={
                activeDevice?.isBluetooth
                  ? { ios: 'dot.radiowaves.left.and.right', android: 'bluetooth_audio' }
                  : { ios: 'hifispeaker.fill', android: 'speaker' }
              }
              size={22}
              tintColor={activeDevice?.isBluetooth ? '#3B82F6' : theme.text}
            />
            <View style={styles.deviceTextCol}>
              <ThemedText type="default" numberOfLines={1}>
                {activeDevice?.name ?? 'System Default Output'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {activeDevice ? formatDeviceType(activeDevice.type) : 'Tap picker to select Bluetooth'}
              </ThemedText>
            </View>
          </View>
          <View style={styles.routePickerWrap}>
            <RoutePickerView
              style={styles.routePicker}
              tintColor={theme.text}
              activeTintColor="#3B82F6"
            />
          </View>
        </View>

        <View style={styles.iosQuickRow}>
          <Pressable
            onPress={() => onSelectDevice('auto')}
            style={[
              styles.quickPill,
              {
                backgroundColor: !isUsingPhoneSpeaker ? '#2563EB' : theme.backgroundSelected,
              },
            ]}>
            <Text
              style={[
                styles.quickPillText,
                { color: !isUsingPhoneSpeaker ? '#FFFFFF' : theme.text },
              ]}>
              Bluetooth / Auto
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onSelectDevice('speaker')}
            style={[
              styles.quickPill,
              {
                backgroundColor: isUsingPhoneSpeaker ? '#2563EB' : theme.backgroundSelected,
              },
            ]}>
            <Text
              style={[
                styles.quickPillText,
                { color: isUsingPhoneSpeaker ? '#FFFFFF' : theme.text },
              ]}>
              Phone Speaker
            </Text>
          </Pressable>
        </View>

        <ThemedText type="small" themeColor="textSecondary" style={styles.iosHint}>
          Tap the AirPlay/Bluetooth icon above to connect or switch Bluetooth speakers.
        </ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.cardHeader}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          OUTPUT SPEAKER
        </ThemedText>
        <Pressable onPress={onRefresh} hitSlop={8}>
          <ThemedText type="small" style={styles.refreshLink}>
            Refresh
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.deviceList}>
        <Pressable
          onPress={() => onSelectDevice('auto')}
          style={[
            styles.deviceRow,
            {
              backgroundColor:
                selectedDeviceId === 'auto' ? theme.backgroundSelected : theme.background,
              borderColor: selectedDeviceId === 'auto' ? '#3B82F6' : 'transparent',
            },
          ]}>
          <View style={styles.rowLeft}>
            <SymbolView
              name={{ ios: 'sparkles', android: 'bluetooth_connected', web: 'bluetooth' }}
              size={20}
              tintColor={selectedDeviceId === 'auto' ? '#3B82F6' : theme.textSecondary}
            />
            <View style={styles.deviceTextCol}>
              <ThemedText type="default">Auto (Prefer Bluetooth)</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {activeDevice ? `Active: ${activeDevice.name}` : 'Selects connected speaker'}
              </ThemedText>
            </View>
          </View>
          {selectedDeviceId === 'auto' && (
            <View style={styles.activeDot} />
          )}
        </Pressable>

        {devices.map((device) => {
          const isSelected =
            selectedDeviceId === device.id ||
            (selectedDeviceId !== 'auto' && device.isActive);

          return (
            <Pressable
              key={device.id}
              onPress={() => onSelectDevice(device.id)}
              style={[
                styles.deviceRow,
                {
                  backgroundColor: isSelected ? theme.backgroundSelected : theme.background,
                  borderColor: isSelected ? '#3B82F6' : 'transparent',
                },
              ]}>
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
                  tintColor={device.isBluetooth ? '#3B82F6' : theme.textSecondary}
                />
                <View style={styles.deviceTextCol}>
                  <ThemedText type="default" numberOfLines={1}>
                    {device.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatDeviceType(device.type)}
                    {device.isActive ? ' • Active' : ''}
                  </ThemedText>
                </View>
              </View>
              {isSelected && <View style={styles.activeDot} />}
            </Pressable>
          );
        })}

        {devices.length === 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            No audio output devices found. Pair a Bluetooth speaker in system settings, then tap
            Refresh.
          </ThemedText>
        )}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refreshLink: {
    color: '#3B82F6',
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
    borderRadius: 12,
    borderWidth: 1.5,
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
  activeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#3B82F6',
    marginLeft: 8,
  },
  iosRouteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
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
    borderRadius: 10,
    alignItems: 'center',
  },
  quickPillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  iosHint: {
    fontSize: 12,
    lineHeight: 16,
  },
});
