export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'accepted' | 'rejected' | 'cancelled' | 'ended' | 'failed';
export type CallRecord = {
  id: string;
  conversation_id: string;
  caller_id: string;
  receiver_id: string;
  call_type: CallType;
  status: CallStatus;
  room_name: string;
  created_at: string;
  accepted_at: string | null;
  ended_at: string | null;
};
export type CallAction = 'accept' | 'reject' | 'cancel' | 'end';
export const TERMINAL_CALL_STATUSES: CallStatus[] = ['rejected', 'cancelled', 'ended', 'failed'];
export function isTerminalCall(status: CallStatus): boolean {
  return TERMINAL_CALL_STATUSES.includes(status);
}
