import { useEffect } from 'react';
import { Vibration } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

/** 'incoming' = ringtone + vibration for the person being called; 'outgoing' = ringback for the caller. */
export type RingKind = 'incoming' | 'outgoing' | null;

const RINGTONE = require('../../../assets/sounds/ringtone.wav');
const RINGBACK = require('../../../assets/sounds/ringback.wav');
/** Wait 0 ms, vibrate 800 ms, pause 1200 ms — repeated while ringing. */
const VIBRATION_PATTERN = [0, 800, 1200];

/**
 * Plays the ringing sound for as long as `kind` is set; stops (and cancels vibration) as soon as
 * it becomes null, e.g. when the call is accepted, rejected, cancelled or the screen closes.
 */
export function useRingtone(kind: RingKind) {
  useEffect(() => {
    if (!kind) return;
    // Ring even when the iPhone's silent switch is on (Android plays on the media stream).
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    const player = createAudioPlayer(kind === 'incoming' ? RINGTONE : RINGBACK);
    player.loop = true;
    player.volume = 1;
    player.play();
    if (kind === 'incoming') Vibration.vibrate(VIBRATION_PATTERN, true);
    return () => {
      try { player.pause(); player.remove(); } catch { /* already released */ }
      if (kind === 'incoming') Vibration.cancel();
    };
  }, [kind]);
}
