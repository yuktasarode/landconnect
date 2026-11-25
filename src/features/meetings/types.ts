export type MeetingStatus = 'open' | 'closed';

export type MeetingMember = {
  user_id: string;
  member_role: 'host' | 'guest';
  last_rung_at?: string | null;
  profile?: { id: string; full_name: string | null } | null;
};

export type MeetingRoom = {
  id: string;
  property_id: string;
  host_id: string;
  title: string;
  room_name: string;
  status: MeetingStatus;
  created_at: string;
  closed_at: string | null;
  property?: { id: string; title: string } | null;
  meeting_room_members?: MeetingMember[];
};

/** Someone the host may invite: they already chat with the host about this property. */
export type InviteCandidate = { userId: string; name: string; conversationId: string };

/** A guest's membership row as delivered by Realtime when they are invited or rung. */
export type MeetingRing = { meeting_id: string; user_id: string; member_role: 'host' | 'guest'; last_rung_at: string | null };
