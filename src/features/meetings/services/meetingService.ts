import { supabase } from '../../../lib/supabase';
import type { InviteCandidate, MeetingRing, MeetingRoom } from '../types';

const MEETING_SELECT = 'id, property_id, host_id, title, room_name, status, created_at, closed_at, property:properties(id,title), meeting_room_members(user_id, member_role, profile:profiles(id,full_name))';

/** Open meeting rooms the current user hosts or was invited to (RLS limits rows to members). */
export async function listMyMeetings(): Promise<MeetingRoom[]> {
  const { data, error } = await supabase.from('meeting_rooms').select(MEETING_SELECT)
    .eq('status', 'open').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as MeetingRoom[];
}

export async function getMeeting(meetingId: string): Promise<MeetingRoom> {
  if (!meetingId) throw new Error('Meeting ID is required');
  const { data, error } = await supabase.from('meeting_rooms').select(MEETING_SELECT).eq('id', meetingId).single();
  if (error) throw error;
  return data as unknown as MeetingRoom;
}

/** The open meeting for a property that the current user belongs to, if any. */
export async function getOpenMeetingForProperty(propertyId: string): Promise<MeetingRoom | null> {
  if (!propertyId) return null;
  const { data, error } = await supabase.from('meeting_rooms').select(MEETING_SELECT)
    .eq('property_id', propertyId).eq('status', 'open').maybeSingle();
  if (error) throw error;
  return (data ?? null) as unknown as MeetingRoom | null;
}

/** People who have a conversation with `hostId` about this property — the only ones who can be invited. */
export async function getInviteCandidates(propertyId: string, hostId: string): Promise<InviteCandidate[]> {
  if (!propertyId || !hostId) return [];
  const { data, error } = await supabase.from('conversations')
    .select('id, conversation_participants(user_id, profile:profiles(id,full_name))')
    .eq('property_id', propertyId);
  if (error) throw error;
  return toInviteCandidates((data ?? []) as unknown as CandidateRow[], hostId);
}

type CandidateRow = { id: string; conversation_participants: { user_id: string; profile?: { full_name: string | null } | null }[] };

export function toInviteCandidates(rows: CandidateRow[], hostId: string): InviteCandidate[] {
  const byUser = new Map<string, InviteCandidate>();
  for (const row of rows) {
    const participants = row.conversation_participants ?? [];
    if (!participants.some((p) => p.user_id === hostId)) continue;
    for (const p of participants) {
      if (p.user_id === hostId || byUser.has(p.user_id)) continue;
      byUser.set(p.user_id, { userId: p.user_id, name: p.profile?.full_name || 'LandConnect user', conversationId: row.id });
    }
  }
  return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function openMeetingRoom(propertyId: string, inviteeIds: string[]): Promise<MeetingRoom> {
  if (!propertyId) throw new Error('Property is required');
  const unique = [...new Set(inviteeIds.filter(Boolean))];
  if (!unique.length) throw new Error('Choose at least one person to invite');
  const { data, error } = await supabase.rpc('open_meeting_room', { target_property: propertyId, invitee_ids: unique });
  if (error) throw error;
  return data as MeetingRoom;
}

export async function closeMeetingRoom(meetingId: string): Promise<MeetingRoom> {
  const { data, error } = await supabase.rpc('close_meeting_room', { target_meeting: meetingId });
  if (error) throw error;
  return data as MeetingRoom;
}

export async function requestMeetingToken(meetingId: string): Promise<{ serverUrl: string; token: string }> {
  if (!meetingId) throw new Error('Meeting ID is required');
  const { data, error } = await supabase.functions.invoke('livekit-token', { body: { meeting_id: meetingId } });
  if (error) throw error;
  if (!data?.serverUrl || !data?.token) throw new Error('Meeting credentials are unavailable');
  return data;
}

/** Fires when the meeting row changes (e.g. the host ends it). */
export function subscribeToMeeting(meetingId: string, callback: (meeting: MeetingRoom) => void) {
  const channel = supabase.channel(`meetings:${meetingId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'meeting_rooms', filter: `id=eq.${meetingId}` }, (payload) => callback(payload.new as MeetingRoom))
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

/** Host only: ring every guest again (also done automatically when the host joins). */
export async function ringMeeting(meetingId: string): Promise<number> {
  const { data, error } = await supabase.rpc('ring_meeting', { target_meeting: meetingId });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** Fires when the signed-in user is invited to a meeting or the host rings them. */
export function subscribeToMeetingRings(userId: string, callback: (ring: MeetingRing) => void) {
  const handler = (payload: { new: unknown }) => callback(payload.new as MeetingRing);
  const filter = `user_id=eq.${userId}`;
  const channel = supabase.channel(`meetings:rings:${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'meeting_room_members', filter }, handler)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'meeting_room_members', filter }, handler)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

/** A ring is worth showing only if it is for a guest and recent (not a stale row replayed later). */
export function isFreshRing(ring: MeetingRing, now: number = Date.now(), windowMs = 60_000): boolean {
  if (ring.member_role !== 'guest' || !ring.last_rung_at) return false;
  const at = Date.parse(ring.last_rung_at);
  return Number.isFinite(at) && now - at < windowMs && at - now < windowMs;
}

// The meeting screen the user currently has open, so a ring for it doesn't open a second copy.
let activeMeetingId: string | null = null;
export function setActiveMeeting(meetingId: string | null) { activeMeetingId = meetingId; }
export function getActiveMeeting() { return activeMeetingId; }
