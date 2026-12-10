import { View } from 'react-native';

/** The stock's screens with the sketch's values (C2, being built). */
export function StockPreview(props: {
  id: 'D-19' | 'D-20' | 'D-21' | 'D-22' | 'D-23' | 'D-25' | 'G-39';
}): React.JSX.Element {
  return <View key={props.id} />;
}
