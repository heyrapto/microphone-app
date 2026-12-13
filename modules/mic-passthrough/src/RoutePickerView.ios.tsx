import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { SymbolView } from 'expo-symbols';
import { View, type ViewProps } from 'react-native';

export interface RoutePickerViewProps extends ViewProps {
  tintColor?: string;
  activeTintColor?: string;
}

const hasNativeModule = requireOptionalNativeModule('MicPassthrough') !== null;

const NativeRoutePickerView = hasNativeModule
  ? requireNativeView<RoutePickerViewProps>('MicPassthrough', 'RoutePickerView')
  : null;

export function RoutePickerView(props: RoutePickerViewProps) {
  if (!NativeRoutePickerView) {
    return (
      <View
        style={[
          { alignItems: 'center', justifyContent: 'center' },
          props.style,
        ]}>
        <SymbolView
          name="airplayaudio"
          size={22}
          tintColor={props.tintColor ?? '#FFFFFF'}
        />
      </View>
    );
  }
  return <NativeRoutePickerView {...props} />;
}
