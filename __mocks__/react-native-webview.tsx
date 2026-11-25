// Jest stand-in: the real WebView needs a native module that does not exist in tests.
import { View } from 'react-native';

export function WebView(props: { testID?: string }) {
  return <View testID={props.testID ?? 'webview'} />;
}
export default WebView;
