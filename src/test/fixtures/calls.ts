import type { CallRecord } from '../../features/calling/types/call';
export const ringingCall: CallRecord = {
  id: 'call-test-001', conversation_id: 'conversation-test-001', caller_id: 'buyer-test-001',
  receiver_id: 'seller-test-001', call_type: 'audio', status: 'ringing', room_name: 'test-room-001',
  created_at: '2026-01-01T00:00:00Z', accepted_at: null, ended_at: null,
};
