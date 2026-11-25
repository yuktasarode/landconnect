import { Alert, Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';
import type { CallType } from './types/call';

export type CallPermissionResult = 'granted' | 'denied' | 'blocked';

function permissionsFor(callType: CallType): Permission[] {
  const wanted: Permission[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (callType === 'video') wanted.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  return wanted;
}

/**
 * Requests microphone (and camera for video) at runtime on Android.
 * iOS shows its own prompt the first time WebRTC opens the device, using the Info.plist strings.
 * 'blocked' means the user chose "Don't ask again", so only the system settings can re-enable it.
 */
export async function requestCallPermissions(callType: CallType): Promise<CallPermissionResult> {
  if (Platform.OS !== 'android') return 'granted';
  const wanted = permissionsFor(callType);
  try {
    const already = await Promise.all(wanted.map((p) => PermissionsAndroid.check(p)));
    if (already.every(Boolean)) return 'granted';
    const result = await PermissionsAndroid.requestMultiple(wanted);
    const values = wanted.map((p) => result[p]);
    if (values.every((v) => v === PermissionsAndroid.RESULTS.GRANTED)) return 'granted';
    if (values.some((v) => v === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)) return 'blocked';
    return 'denied';
  } catch {
    return 'denied';
  }
}

export function permissionMessage(callType: CallType): string {
  return callType === 'video'
    ? 'LandConnect needs camera and microphone access for video calls.'
    : 'LandConnect needs microphone access for audio calls.';
}

/** Explains a refusal; offers a shortcut to system settings when Android will no longer prompt. */
export function alertPermissionProblem(callType: CallType, result: Exclude<CallPermissionResult, 'granted'>): void {
  const message = permissionMessage(callType);
  if (result === 'blocked') {
    Alert.alert('Permission needed', `${message} Enable it in Settings → Permissions, then try again.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } },
    ]);
  } else {
    Alert.alert('Permission needed', `${message} Please allow access and try again.`);
  }
}

/** Requests permissions and shows the explanation on failure. Returns true when the call may proceed. */
export async function ensureCallPermissions(callType: CallType): Promise<boolean> {
  const result = await requestCallPermissions(callType);
  if (result === 'granted') return true;
  alertPermissionProblem(callType, result);
  return false;
}
