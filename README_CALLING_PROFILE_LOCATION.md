# Stage 7/8 patch notes (LandConnect)

## Important implementation boundary

This patch adds the call-record lifecycle, incoming-call realtime notification, Supabase token endpoint, call action entry points, Profile route, and coordinate validation/external map preview. **It does not yet establish or render LiveKit WebRTC media.** The calling screen intentionally states this limitation. The LiveKit SDK/native development-build integration remains a required follow-up checkpoint before real audio/video is available.

## Apply and verify

1. Apply the patch from the repository root: `git apply LandConnect_Stage_7_8.patch`
2. Install dependencies already required by the existing app if needed: `npm ci`
3. Run `npm test` and `npm run typecheck`.
4. Apply the new Supabase migration: `supabase db push` (review the migration first).
5. Deploy the Edge Function: `supabase functions deploy livekit-token`.
6. Configure Edge Function secrets (do not put these in Expo env files):
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
7. Real media is not enabled until the Expo-compatible LiveKit React Native packages, native config plugins, runtime camera/microphone permissions, development build, and actual room publication/subscription are implemented and validated on two clients.

## Current call MVP behavior in this patch

- Call records are created only through a security-definer RPC that verifies both people are participants in the same conversation.
- Call lifecycle updates are restricted to participants and role-specific transitions.
- Incoming ringing calls trigger an in-app alert while the app is active.
- Token endpoint validates the Supabase session, call participation, active call status, and issues room-scoped LiveKit tokens.
- Tokens and LiveKit secrets are not persisted in the database.

Background/terminated incoming calls, push notifications, real media, reconnection, and cleanup of SDK media resources remain out of scope for this patch.

## Stage 8 behavior

- Profile route displays profile/auth details, account role, and navigation to My Listings/Messages/logout.
- My Listings already exists in the repository and is reused.
- Property details show address/coordinate fallback and an external Google Maps link when coordinates are valid. This is not an in-app map marker.
