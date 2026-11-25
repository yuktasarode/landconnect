import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { getActiveMeeting, getMeeting, isFreshRing, subscribeToMeetingRings } from '../services/meetingService';
import type { MeetingRing } from '../types';

/**
 * Rings invited guests: when the host invites them or starts/re-rings the meeting, open the
 * full-screen "Incoming meeting" screen (Join / Decline), like an incoming call.
 */
export default function MeetingRingListener() {
  const { user } = useAuth();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    const onRing = (ring: MeetingRing) => {
      const key = `${ring.meeting_id}:${ring.last_rung_at}`;
      if (!alive || handled.current.has(key) || !isFreshRing(ring)) return;
      handled.current.add(key);
      if (getActiveMeeting() === ring.meeting_id) return; // already on this meeting's screen
      // Only ring for meetings that are still open (the row is readable because we are a member).
      getMeeting(ring.meeting_id)
        .then((meeting) => {
          if (!alive || meeting.status !== 'open') return;
          router.push({ pathname: '/(app)/meetings/[meetingId]', params: { meetingId: meeting.id, incoming: '1' } });
        })
        .catch(() => {});
    };
    const unsubscribe = subscribeToMeetingRings(user.id, onRing);
    return () => { alive = false; unsubscribe(); };
  }, [user?.id]);

  return null;
}
