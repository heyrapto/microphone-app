import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

export interface RoutePickerViewProps extends ViewProps {
  tintColor?: string;
  activeTintColor?: string;
}

const NativeRoutePickerView = requireNativeView<RoutePickerViewProps>(
  'MicPassthrough',
  'RoutePickerView'
);

export function RoutePickerView(props: RoutePickerViewProps) {
  return <NativeRoutePickerView {...props} />;
}
