// Deploy with Supabase Functions. Store LIVEKIT_URL, LIVEKIT_API_KEY and
// LIVEKIT_API_SECRET using `supabase secrets set`; never expose these to Expo.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessToken } from 'npm:livekit-server-sdk@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authorization = req.headers.get('Authorization');
    if (!authorization) return json({ error: 'Unauthorized' }, 401);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json().catch(() => null);
    const callId = body?.call_id;
    const meetingId = body?.meeting_id;

    const serverUrl = Deno.env.get('LIVEKIT_URL');
    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');

    // Group meeting room: RLS only returns rooms the caller is a member of.
    if (typeof meetingId === 'string' && meetingId) {
      const { data: meeting, error } = await supabase.from('meeting_rooms').select('id,status,room_name')
        .eq('id', meetingId).maybeSingle();
      if (error || !meeting) return json({ error: 'Meeting room not found' }, 404);
      if (meeting.status !== 'open') return json({ error: 'This meeting has ended' }, 409);
      if (!serverUrl || !apiKey || !apiSecret) return json({ error: 'Calling service is not configured' }, 503);
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', authData.user.id).maybeSingle();
      const token = new AccessToken(apiKey, apiSecret, {
        identity: authData.user.id,
        name: profile?.full_name || 'LandConnect user',
        ttl: '10m',
        metadata: JSON.stringify({ meeting_id: meeting.id }),
      });
      token.addGrant({ roomJoin: true, room: meeting.room_name, canPublish: true, canSubscribe: true });
      return json({ serverUrl, token: await token.toJwt() }, 200);
    }

    if (typeof callId !== 'string' || !callId) return json({ error: 'call_id or meeting_id is required' }, 400);
    const { data: call, error } = await supabase.from('calls').select('id,caller_id,receiver_id,status,room_name')
      .eq('id', callId).single();
    if (error || !call) return json({ error: 'Call not found' }, 404);
    if (![call.caller_id, call.receiver_id].includes(authData.user.id)) return json({ error: 'Forbidden' }, 403);
    if (!['ringing', 'accepted'].includes(call.status)) return json({ error: 'Call is no longer active' }, 409);
    if (!serverUrl || !apiKey || !apiSecret) return json({ error: 'Calling service is not configured' }, 503);

    const token = new AccessToken(apiKey, apiSecret, {
      identity: authData.user.id,
      ttl: '10m',
      metadata: JSON.stringify({ call_id: call.id }),
    });
    token.addGrant({ roomJoin: true, room: call.room_name, canPublish: true, canSubscribe: true });
    return json({ serverUrl, token: await token.toJwt() }, 200);
  } catch (error) {
    console.error('livekit-token error', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'Unable to authorize call connection' }, 500);
  }
});

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
