import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { buildMapHtml, parseMapEvent } from '../mapHtml';
import type { PropertyMapProps } from './PropertyMap';

type MapWindow = Window & { lcSetPicked?: (lat: number | null, lng?: number, pan?: boolean) => void; lcSelect?: (id: string) => void };

/** Web build: the same Leaflet page rendered in an iframe. */
export default function PropertyMap({ markers = [], center, zoom, fitMarkers, interactive, onPick, picked, selectedId, onMarkerPress, style, testID }: PropertyMapProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [initialPicked] = useState(picked ?? null);
  const pickable = !!onPick;
  const html = useMemo(
    () => buildMapHtml({ markers, center, zoom, fitMarkers, interactive, pickable, picked: initialPicked }),
    [markers, center, zoom, fitMarkers, interactive, pickable, initialPicked],
  );

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow || typeof event.data !== 'string') return;
      const parsed = parseMapEvent(event.data);
      if (!parsed) return;
      if (parsed.type === 'ready') setReady(true);
      else if (parsed.type === 'markerPress') onMarkerPress?.(parsed.id);
      else if (parsed.type === 'pick') onPick?.({ latitude: parsed.latitude, longitude: parsed.longitude });
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onMarkerPress, onPick]);

  useEffect(() => {
    const win = frameRef.current?.contentWindow as MapWindow | null | undefined;
    if (!ready || !win?.lcSetPicked) return;
    if (picked) win.lcSetPicked(picked.latitude, picked.longitude, true);
    else win.lcSetPicked(null);
  }, [ready, picked]);

  useEffect(() => {
    const win = frameRef.current?.contentWindow as MapWindow | null | undefined;
    if (ready) win?.lcSelect?.(selectedId ?? '');
  }, [ready, selectedId]);

  return (
    <View style={[styles.wrap, style]} testID={testID}>
      <iframe ref={frameRef} srcDoc={html} title="Property map" style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { overflow: 'hidden', backgroundColor: '#e6ece9' } });
