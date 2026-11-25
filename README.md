# LandConnect

React Native / Expo Router prototype for a land marketplace with Supabase authentication, property listings, property-linked messaging, realtime updates, and a call lifecycle.

## Current prototype capabilities

- Email/password authentication with session persistence.
- Buyer, Seller, and Broker account role selection at signup. Role is selected only during signup and cannot be changed through the profile update UI; database migration `202611250001_signup_role_metadata.sql` applies the signup metadata role with a safe Buyer fallback.
- Supabase-backed land listings, property details, listing creation/editing, image uploads, search, and ownership-based access rules.
- Persistent conversations and messages, property-linked conversations, message history, and Supabase Realtime message subscriptions.
- Call initiation, incoming-call notification, call lifecycle state transitions, and call-token endpoint.

## Known incomplete features

- **Live audio/video is not implemented.** LiveKit token generation and call lifecycle are present, but the native media SDK/room connection, local and remote media rendering, and real call controls are not.
- **Interactive in-app maps are not implemented.** Coordinates can be entered for a property and opened through the existing external Maps link, but there is no native map view or map-based coordinate selection.
- **Real two-device E2E verification is still required.** Jest workflow tests use mocked or in-memory service boundaries and are not a substitute for live Supabase and device tests.

## Setup

1. Install Node.js 22 (or the compatible Node version used by your Expo SDK tooling).
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. Install dependencies: `npm ci`.
4. Apply all SQL migrations from `supabase/migrations` to your Supabase project in order. For signup roles, include migration `202611250001_signup_role_metadata.sql`; for serialized call creation, include `202611250002_call_start_lock.sql`.
5. Start Expo: `npm start`.


## Quality checks

```bash
npm test -- --runInBand
npm run typecheck
```

Live Supabase integration checks (creates test users; use a dedicated test Supabase project):

```bash
npm run test:supabase
```

## Android permissions and development build

Camera and microphone Android permissions are declared in app configuration in preparation for native calling integration. Permission declarations alone do not connect media. LiveKit SDK integration and an Android development/release build remain required for real calls.


## Architecture overview

- `app/`: Expo Router screens and route groups.
- `src/features/auth`: authentication services and auth state provider.
- `src/features/marketplace`: property types, service and components.
- `src/features/messaging`: conversation/message services, UI and Realtime.
- `src/features/calling`: call lifecycle service, listener, and call screen.
- `src/features/propertyLocation`: coordinate validation and Maps URL fallback.
- `supabase/migrations`: database schema, RLS, RPCs, Realtime publication and storage policies.
- `supabase/functions/livekit-token`: token issuance endpoint.


## Demo outline

1. Register a Seller account and create a listing.
2. Register a Buyer account on a separate session/device.
3. Find the listing in Discover and open details.
4. Start a property-linked conversation and exchange messages.
5. Demonstrate incoming-call lifecycle. Do not claim audio/video works until LiveKit media integration has been completed and verified on two devices.


## Manual acceptance checks

Use the checklist in `docs/MANUAL_VERIFICATION.md` for one-device, two-user, calling, and release checks.

## AI-assisted development

AI tools were used for debugging, implementation support, test planning, code review, and documentation. The developer should review and understand every change and be prepared to explain architecture, authorization, database design, and limitations during evaluation.
