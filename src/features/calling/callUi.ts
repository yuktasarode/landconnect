import type { CallRecord } from './types/call';

/** How long the caller waits for an answer before the call is cancelled as "No answer". */
export const RING_TIMEOUT_MS = 40_000;
/** How long the end-of-call summary is shown before leaving the call screen. */
export const END_SCREEN_MS = 1_500;

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Text shown once a call has reached a terminal state, from the viewer's perspective. */
export function describeEndedCall(call: Pick<CallRecord, 'status' | 'caller_id'>, viewerId: string | undefined, timedOut = false): string {
  const isCaller = viewerId === call.caller_id;
  switch (call.status) {
    case 'rejected':
      return isCaller ? 'Call declined' : 'You declined the call';
    case 'cancelled':
      if (isCaller) return timedOut ? 'No answer' : 'Call cancelled';
      return 'Missed call';
    case 'failed':
      return isCaller ? 'No answer' : 'Missed call';
    case 'ended':
      return 'Call ended';
    default:
      return '';
  }
}

/** LiveKit audio output id for the current platform (see AudioSession.getAudioOutputs). */
export function audioOutputFor(platform: string, speakerOn: boolean): string {
  if (platform === 'ios') return speakerOn ? 'force_speaker' : 'default';
  return speakerOn ? 'speaker' : 'earpiece';
}

export function initialsFor(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}
