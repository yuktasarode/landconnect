import { Vibration } from 'react-native';

jest.mock('expo-audio', () => jest.requireActual('../../../../__mocks__/expo-audio'));
import { renderHook } from '@testing-library/react-native';
import { useRingtone, type RingKind } from '../useRingtone';

// The jest mock in __mocks__/expo-audio.ts records every player it creates.
const players = () => jest.requireMock('expo-audio').__players as { loop: boolean; play: jest.Mock; pause: jest.Mock; remove: jest.Mock }[];

describe('useRingtone', () => {
  beforeEach(() => {
    players().length = 0;
    jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
    jest.spyOn(Vibration, 'cancel').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('loops the ringtone and vibrates for an incoming call, then stops when answered', async () => {
    const { rerender } = await renderHook(({ kind }: { kind: RingKind }) => useRingtone(kind), { initialProps: { kind: 'incoming' as RingKind } });
    expect(players()).toHaveLength(1);
    expect(players()[0].loop).toBe(true);
    expect(players()[0].play).toHaveBeenCalled();
    expect(Vibration.vibrate).toHaveBeenCalledWith([0, 800, 1200], true);
    await rerender({ kind: null });
    expect(players()[0].pause).toHaveBeenCalled();
    expect(players()[0].remove).toHaveBeenCalled();
    expect(Vibration.cancel).toHaveBeenCalled();
  });

  it('plays ringback without vibration for the caller', async () => {
    await renderHook(() => useRingtone('outgoing'));
    expect(players()).toHaveLength(1);
    expect(players()[0].play).toHaveBeenCalled();
    expect(Vibration.vibrate).not.toHaveBeenCalled();
  });

  it('stays silent when nothing is ringing', async () => {
    await renderHook(() => useRingtone(null));
    expect(players()).toHaveLength(0);
  });
});
