import { buildMapHtml, formatShortPrice, parseMapEvent, toMapMarkers } from '../mapHtml';
import { parseCoordinateInputs } from '../locationUtils';

describe('toMapMarkers', () => {
  it('keeps only listings with valid coordinates', () => {
    const markers = toMapMarkers([
      { id: 'a', title: 'Plot A', price: 2500000, latitude: 19.07, longitude: 72.87 },
      { id: 'b', title: 'No location', price: 100, latitude: null, longitude: null },
      { id: 'c', title: 'Bad lat', latitude: 120, longitude: 10 },
    ]);
    expect(markers).toEqual([{ id: 'a', latitude: 19.07, longitude: 72.87, label: 'Plot A · ₹25L' }]);
  });
});

describe('formatShortPrice', () => {
  it.each([[950, '950'], [45000, '45K'], [2500000, '25L'], [12000000, '1.2Cr'], [150000000, '15Cr']])('%d → %s', (price, out) => {
    expect(formatShortPrice(price)).toBe(out);
  });
});

describe('parseMapEvent', () => {
  it('accepts well-formed events', () => {
    expect(parseMapEvent('{"type":"ready"}')).toEqual({ type: 'ready' });
    expect(parseMapEvent('{"type":"markerPress","id":"p1"}')).toEqual({ type: 'markerPress', id: 'p1' });
    expect(parseMapEvent('{"type":"pick","latitude":18.5,"longitude":73.8}')).toEqual({ type: 'pick', latitude: 18.5, longitude: 73.8 });
  });
  it('rejects malformed or out-of-range events', () => {
    expect(parseMapEvent('not json')).toBeNull();
    expect(parseMapEvent('{"type":"pick","latitude":200,"longitude":0}')).toBeNull();
    expect(parseMapEvent('{"type":"markerPress"}')).toBeNull();
    expect(parseMapEvent('{"type":"other"}')).toBeNull();
  });
});

describe('buildMapHtml', () => {
  it('escapes listing text so it cannot break out of the script block', () => {
    const html = buildMapHtml({ markers: [{ id: 'x', label: '</script><img onerror=alert(1)>', latitude: 1, longitude: 1 }] });
    expect(html).not.toContain('</script><img');
    expect(html).toContain('\\u003c/script>');
  });
  it('falls back to the default centre for invalid coordinates', () => {
    const html = buildMapHtml({ markers: [], center: { latitude: 999, longitude: 0 } });
    expect(html).toContain('"center":{"latitude":22.5,"longitude":79}');
  });
  it('enables picking only when asked', () => {
    expect(buildMapHtml({ markers: [], pickable: true })).toContain('"pickable":true');
    expect(buildMapHtml({ markers: [] })).toContain('"pickable":false');
  });
});

describe('parseCoordinateInputs', () => {
  it('returns a pin only for two valid numbers', () => {
    expect(parseCoordinateInputs('18.52', '73.85')).toEqual({ latitude: 18.52, longitude: 73.85 });
    expect(parseCoordinateInputs('', '73.85')).toBeNull();
    expect(parseCoordinateInputs('abc', '73.85')).toBeNull();
    expect(parseCoordinateInputs('95', '73.85')).toBeNull();
  });
});
