import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { buildMapHtml, parseMapEvent, type LatLng, type MapMarker } from '../mapHtml';

export type PropertyMapProps = {
  markers?: MapMarker[];
  center?: LatLng | null;
  zoom?: number;
  fitMarkers?: boolean;
  interactive?: boolean;
  /** When set, tapping the map picks a location. */
  onPick?: (location: LatLng) => void;
  picked?: LatLng | null;
  selectedId?: string | null;
  onMarkerPress?: (id: string) => void;
  /** Fires true while a finger is on the map, so a parent ScrollView can pause scrolling. */
  onTouchActive?: (active: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const EMPTY: MapMarker[] = [];

// react-native-webview's published types do not resolve against this React Native version's
// types (every prop becomes `never`), so describe the small surface this component uses.
type WebViewHandle = { injectJavaScript: (script: string) => void };
type MapWebViewProps = {
  ref?: Ref<WebViewHandle>;
  source: { html: string; baseUrl?: string };
  originWhitelist?: string[];
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  nestedScrollEnabled?: boolean;
  setSupportMultipleWindows?: boolean;
  style?: StyleProp<ViewStyle>;
  onLoadStart?: () => void;
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
};
const MapWebView = WebView as unknown as ComponentType<MapWebViewProps>;

/** OpenStreetMap (Leaflet) inside a WebView — no API key needed. */
export default function PropertyMap({ markers = EMPTY, center, zoom, fitMarkers, interactive, onPick, picked, selectedId, onMarkerPress, onTouchActive, style, testID }: PropertyMapProps) {
  const webRef = useRef<WebViewHandle>(null);
  const [ready, setReady] = useState(false);
  // The initial pin is baked into the page; later changes are pushed in without reloading the map.
  const [initialPicked] = useState(picked ?? null);
  const pickable = !!onPick;
  const html = useMemo(
    () => buildMapHtml({ markers, center, zoom, fitMarkers, interactive, pickable, picked: initialPicked }),
    [markers, center, zoom, fitMarkers, interactive, pickable, initialPicked],
  );

  useEffect(() => {
    if (!ready) return;
    const js = picked ? `window.lcSetPicked(${picked.latitude}, ${picked.longitude}, true); true;` : 'window.lcSetPicked(null); true;';
    webRef.current?.injectJavaScript(js);
  }, [ready, picked]);

  useEffect(() => {
    if (!ready) return;
    webRef.current?.injectJavaScript(`window.lcSelect(${JSON.stringify(selectedId ?? '')}); true;`);
  }, [ready, selectedId]);

  return (
    <View
      style={[styles.wrap, style]}
      testID={testID}
      onTouchStart={() => onTouchActive?.(true)}
      onTouchEnd={() => onTouchActive?.(false)}
      onTouchCancel={() => onTouchActive?.(false)}
    >
      <MapWebView
        ref={webRef}
        source={{ html, baseUrl: 'https://landconnect.app/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        setSupportMultipleWindows={false}
        style={styles.web}
        onLoadStart={() => setReady(false)}
        onMessage={(event) => {
          const parsed = parseMapEvent(event.nativeEvent.data);
          if (!parsed) return;
          if (parsed.type === 'ready') setReady(true);
          else if (parsed.type === 'markerPress') onMarkerPress?.(parsed.id);
          else if (parsed.type === 'pick') onPick?.({ latitude: parsed.latitude, longitude: parsed.longitude });
        }}
      />
      {!ready && <View style={styles.loading} pointerEvents="none"><ActivityIndicator color="#1e5a43" /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#e6ece9' },
  web: { flex: 1, backgroundColor: 'transparent' },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
