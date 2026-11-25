import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import { ensureCallPermissions, requestCallPermissions } from '../callPermissions';

const { RECORD_AUDIO, CAMERA } = PermissionsAndroid.PERMISSIONS;
const { GRANTED, DENIED, NEVER_ASK_AGAIN } = PermissionsAndroid.RESULTS;

describe('call permissions (Android)', () => {
  const originalOS = Platform.OS;
  beforeEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
  });
  afterAll(() => { Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS }); });

  it('skips the prompt when already granted', async () => {
    (PermissionsAndroid.check as jest.Mock).mockResolvedValue(true);
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple');
    await expect(requestCallPermissions('video')).resolves.toBe('granted');
    expect(request).not.toHaveBeenCalled();
  });

  it('asks only for the microphone on audio calls', async () => {
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({ [RECORD_AUDIO]: GRANTED } as any);
    await expect(requestCallPermissions('audio')).resolves.toBe('granted');
    expect(request).toHaveBeenCalledWith([RECORD_AUDIO]);
  });

  it('asks for microphone and camera on video calls', async () => {
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({ [RECORD_AUDIO]: GRANTED, [CAMERA]: DENIED } as any);
    await expect(requestCallPermissions('video')).resolves.toBe('denied');
    expect(request).toHaveBeenCalledWith([RECORD_AUDIO, CAMERA]);
  });

  it('reports blocked and offers Settings when "don\'t ask again" was chosen', async () => {
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({ [RECORD_AUDIO]: NEVER_ASK_AGAIN } as any);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await expect(ensureCallPermissions('audio')).resolves.toBe(false);
    const buttons = alert.mock.calls[0][2]!;
    buttons.find((b) => b.text === 'Open Settings')!.onPress!();
    expect(open).toHaveBeenCalled();
  });
});
