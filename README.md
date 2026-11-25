# LandConnect – Land Marketplace Mobile App

A functional prototype of a land marketplace for **buyers, sellers and brokers**: browse land listings, list and manage property, view land on a map, chat, hold property meeting rooms, and make **in-app audio and video calls** without ever sharing a phone number.

Built with **React Native (Expo, TypeScript)**, **Supabase** (PostgreSQL, Auth, Realtime, Storage, Edge Functions) and **LiveKit** (WebRTC audio/video).

| Deliverable | Link |
|---|---|
| Android APK | _add EAS build link_ |
| Demo video | _add video link_ |
| Repository | _add GitHub link_ |

---

## Contents

1. [Features](#features)
2. [Quick start (demo accounts)](#quick-start-demo-accounts)
3. [Setup and running locally](#setup-and-running-locally)
4. [Building the APK](#building-the-apk)
5. [Testing](#testing)
6. [Architecture](#architecture)
7. [Feature implementation notes](#feature-implementation-notes)
8. [Technical decisions and challenges](#technical-decisions-and-challenges)
9. [Known limitations](#known-limitations)
10. [AI-assisted development](#ai-assisted-development)

---

## Features

| Requirement | What the app does |
|---|---|
| **Authentication & roles** | Email/password sign-up and login, persistent sessions, Buyer / Seller / Broker roles chosen at sign-up. The role can't be changed from the app afterwards (a database trigger enforces this). See [Buyer, Seller and Broker](#buyer-seller-and-broker). |
| **Community / listings** | Discover page with photos, price, area, type and location; text search and property-type filters; property detail page with photo gallery; a **Listed by Owner / Listed by Broker** badge on every listing. |
| **Listing management** | Sellers and brokers create, edit, pause/reactivate and manage their own listings with up to 8 photos, price, area, description and map location. Buyers cannot list. |
| **Maps & geolocation** | Full-screen map of all listings with price pins; embedded map on each property; tap-to-pin and "use my current location" when creating/editing a listing; "Directions" hands off to the phone's maps app. |
| **Messaging** | WhatsApp-style chats tied to a property, delivered in realtime, with persistent history and pagination. |
| **Meeting rooms** | A listing owner opens a group audio/video room for a property and invites the buyers/brokers who have messaged them about it. Invited guests' phones **ring** with a full-screen Join / Decline screen when the host starts the meeting. |
| **Audio & video calling** | Start audio or video calls from a chat; the receiver's phone **rings and vibrates** on a full-screen incoming-call screen while the caller hears a ringback tone; accept, reject, cancel or end; mute, camera on/off, camera flip, speaker/earpiece. Microphone/camera permission is requested before the call connects. |
| **Privacy & access control** | No phone numbers are collected or shown; every table is protected by Row Level Security; only chat participants see each other's names; meeting rooms are invite-only. |

---

## Quick start (demo accounts)

The database is seeded with demo accounts and listings (password for all: `LandConnect@123`):

| Role | Email |
|---|---|
| Buyer | `demo.buyer@landconnect.dev` |
| Seller | `demo.seller@landconnect.dev` |
| Broker | `demo.broker@landconnect.dev` |

**Suggested demo flow (two phones):**
1. Phone A: log in as the **buyer**, open a listing, tap **Contact owner** and send a message.
2. Phone B: log in as the **seller**; the message arrives in realtime. Reply.
3. In the chat, tap the **phone** or **video** icon. Phone B hears the ringback tone; Phone A rings, vibrates and shows the incoming call. Accept, then try mute, camera off/on and flip, and end the call.
4. Tap the **map** icon on Discover to browse listings geographically. Note the **Listed by Owner / Broker** badges on the listing cards.
5. As the seller, open your listing and tap **Start meeting room**, invite the buyer (and the broker if they have also messaged them about it), then tap **Join meeting**. The invited phones ring with a full-screen incoming-meeting screen; they tap **Join**. Inside the room the host can **Ring again**, **Invite** more people or **End for everyone**.

---

## Setup and running locally

### Prerequisites

- Node.js 20+ and npm
- An Android phone or emulator (calls and maps need a **development build**, not Expo Go, because they use native modules)
- A Supabase project, plus the [Supabase CLI](https://supabase.com/docs/guides/cli) (`npx supabase`)
- A LiveKit server: [LiveKit Cloud](https://cloud.livekit.io) free tier, or self-hosted
- An Expo account for EAS builds: `npx eas-cli@latest login`

### 1. Install

```bash
git clone <repo-url>
cd landconnect
npm install
```

### 2. Environment variables

**All variables at a glance**

| Variable | Where it is set | Where to get the value |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `.env` in the project root (and the EAS environment for cloud builds) | Supabase dashboard → your project → **Project Settings → Data API** (or **Connect**) → *Project URL*, e.g. `https://abcdefgh.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `.env` (and EAS environment) | Supabase dashboard → **Project Settings → API Keys** → the **anon / public** key. Safe to ship in the app: every table is protected by RLS. |
| `LIVEKIT_URL` | Supabase Edge Function secret (step 5) | [LiveKit Cloud](https://cloud.livekit.io) → your project → **Settings** → *WebSocket URL*, e.g. `wss://myproject-abc123.livekit.cloud` |
| `LIVEKIT_API_KEY` | Supabase Edge Function secret | LiveKit Cloud → **Settings → API Keys** → *Create key* → the key (starts with `API…`) |
| `LIVEKIT_API_SECRET` | Supabase Edge Function secret | Shown once when you create the API key above. Copy it straight away. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Set **automatically** by Supabase for every Edge Function | Nothing to do: `livekit-token` reads them to check the caller's login. |

Never put the LiveKit API secret or the Supabase **service_role** key in `.env` or anywhere in the app. Anything prefixed `EXPO_PUBLIC_` is bundled into the APK and readable by anyone.

**Create the app's `.env`:**

```bash
cp .env.example .env
```

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

`npm run test:supabase` (integration tests against a real project) reads the same two values from `.env`.

### 3. Database

Your **project ref** is the part of the Project URL before `.supabase.co` (also under Project Settings → General → *Project ID*). `link` asks for the **database password** you chose when creating the project (reset it under Project Settings → Database if needed).

```bash
npx supabase login                                  # opens the browser once
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

This applies every migration in `supabase/migrations` in order: profiles and roles → marketplace and storage → messaging → calling → grants and privileges → demo seed data → meeting rooms → meeting ringing → "listed by" badge.

### 4. Email confirmation (Auth settings)

In the Supabase dashboard, go to **Authentication → Sign In / Providers → Email** and turn **Confirm email** off. Supabase's built-in email service only sends about **2 emails per hour**, which isn't enough for testing sign-ups (see [Known limitations](#known-limitations)). If you add your own SMTP provider under Authentication → Emails, you can turn it back on; the app already handles the "check your email" flow.

### 5. LiveKit token function

1. Create a free project at [cloud.livekit.io](https://cloud.livekit.io).
2. Copy the **WebSocket URL** and create an **API key + secret** (Settings → API Keys).
3. Store them as Edge Function secrets and deploy the function:

```bash
npx supabase secrets set LIVEKIT_URL=wss://<your-project>.livekit.cloud \
  LIVEKIT_API_KEY=<key> LIVEKIT_API_SECRET=<secret>
npx supabase functions deploy livekit-token
npx supabase secrets list        # check the three LIVEKIT_* names are there
```

If these secrets are missing, calls fail with "Calling service is not configured".

### 6. Run the app

```bash
npx expo run:android       # builds and installs a development build
# or build in the cloud and install the APK:
npx eas-cli@latest build --profile development --platform android
npx expo start             # then open the installed dev build
```

---

## Building the APK

`eas.json` defines three profiles:

| Profile | Output | Use |
|---|---|---|
| `development` | APK with the dev client | Day-to-day development (`npx expo start`) |
| `preview` | Standalone APK | **Share with reviewers / install on test phones** |
| `production` | Store build (AAB) | Play Store submission |

```bash
npx eas-cli@latest build --profile preview --platform android
```

EAS prints a download link and QR code when the build finishes. Install the APK on Android (allow "install unknown apps"). `.env` is not uploaded to EAS, so cloud builds need the two app variables set in the EAS environment that matches the profile (`development`, `preview` or `production`):

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-key> --visibility plaintext
```

Without them the app stops on launch with "Supabase environment variables are missing".

---

## Testing

```bash
npm test              # Jest: 250 unit/component/workflow tests
npm run typecheck     # TypeScript
npm run lint          # ESLint (expo lint)
npm run test:db       # applies all migrations to a throwaway local Postgres and runs the SQL tests
npm run test:supabase # integration tests against a real Supabase project (uses .env)
```

- **Jest** covers auth validation, role permissions, listing validation, messaging (deduplication, pagination, failures), the call lifecycle (every transition, duplicate events, stale calls, ring timeout), call permissions, ringtone/ringback behaviour, map data handling (marker conversion, event parsing, HTML escaping), meeting-room services and ring freshness, and the listing badge.
- **`test:db`** runs the real migrations and RLS policies on a local Postgres. It checks a 235-cell role × table access matrix, the messaging and calling flows (including outsiders trying to read or join), meeting-room rules (only the owner can host, only people who messaged them can be invited, uninvited users see nothing, only the host can ring guests), the "listed by" badge (set from the owner's role, can't be faked) and the demo seed data.
- **Manual device checks** are listed in [`docs/MANUAL_VERIFICATION.md`](docs/MANUAL_VERIFICATION.md).

---

## Architecture

```text
┌──────────────────────────── LandConnect app (React Native + Expo) ────────────────────────────┐
│  Expo Router screens (app/)                                                                     │
│   auth · discover · property · create/edit listing · map · messages · calling · meetings       │
│  Feature modules (src/features/)                                                                │
│   auth · marketplace · propertyLocation · messaging · calling · meetings                       │
└───────────────┬───────────────────────────────┬──────────────────────────────┬─────────────────┘
                │ supabase-js (REST + Realtime)  │ functions.invoke              │ WebRTC media
                ▼                               ▼                              ▼
┌────────────────────────── Supabase ──────────────────────────┐      ┌─────────────────┐
│ Auth (email/password)                                         │      │  LiveKit server │
│ PostgreSQL + Row Level Security                               │      │  (SFU: audio/   │
│   profiles · properties · property_images · conversations     │      │   video rooms)  │
│   messages · calls · meeting_rooms · meeting_room_members     │      └────────▲────────┘
│ RPCs: start_conversation · start_call · transition_call       │               │ signed JWT
│       open_meeting_room · close_meeting_room · ring_meeting   │               │ (10 min)
│ Realtime: messages · calls · meeting rooms + member rings     │      ┌────────┴────────┐
│ Storage: landconnect-property-images                          │─────▶│ Edge Function   │
└───────────────────────────────────────────────────────────────┘      │ livekit-token   │
                                                                        └─────────────────┘
Maps: OpenStreetMap tiles rendered by Leaflet inside react-native-webview.
Ringing: expo-audio (looping ringtone / ringback) + React Native Vibration.
```

### Code layout

| Path | Contents |
|---|---|
| `app/` | Expo Router routes. `(auth)/` holds welcome, login and signup. `(app)/` holds the signed-in screens; its `_layout.tsx` guards the session and mounts the incoming-call and meeting-ring listeners. |
| `src/features/auth` | `AuthProvider` (session + profile state), auth service, role permissions |
| `src/features/marketplace` | Listing service (CRUD, validation, image upload with rollback), `PropertyCard`, `ListedByBadge` |
| `src/features/propertyLocation` | Coordinate validation, Leaflet page builder (`mapHtml.ts`), `PropertyMap`, `LocationPicker` |
| `src/features/messaging` | Conversation and message services (realtime, pagination), chat components |
| `src/features/calling` | Call service (lifecycle RPCs, realtime, stale-call reconcile), `CallRoom` (LiveKit), `IncomingCallListener`, `callPermissions`, `useRingtone` |
| `src/features/meetings` | Meeting-room service, the group `MeetingRoom` (LiveKit) and `MeetingRingListener` |
| `assets/sounds` | `ringtone.wav` (incoming) and `ringback.wav` (outgoing), original tones generated for this app |
| `supabase/migrations` | Schema, RLS, RPCs, grants and seed data, applied in filename order |
| `supabase/functions/livekit-token` | Issues LiveKit tokens after checking call or meeting membership |
| `supabase/tests` | SQL tests run by `npm run test:db` |

---

## Feature implementation notes

### Authentication and roles

- Supabase Auth with email/password. Sessions persist through AsyncStorage and are restored on launch.
- **Email verification is turned off** in this project, so a new account can log in straight after sign-up. Supabase's built-in email sender is limited to about 2 emails per hour, which made sign-up testing and demos unreliable. The app still supports the verification flow: if confirmation is turned on, sign-up shows a "check your email" message instead of logging in.
- The role is picked at sign-up and copied into `profiles.role` by the `handle_new_user` trigger. Unknown values fall back to Buyer.
- Clients can update only `profiles.full_name`. Column privileges block role changes, so nobody can upgrade themselves to Seller or Broker.
- Only Sellers and Brokers can insert listings. This is enforced by RLS, not just hidden in the UI. Only owners can edit, change status or delete.

### Buyer, Seller and Broker

| | Buyer | Seller | Broker |
|---|---|---|---|
| Browse listings, map, property details | ✅ | ✅ | ✅ |
| Message and call listing owners | ✅ | ✅ | ✅ |
| Create, edit, pause listings (own only) | — | ✅ | ✅ |
| Host meeting rooms for own listings | — | ✅ | ✅ |
| Be invited to meetings (after messaging the owner) | ✅ | ✅ | ✅ |
| Badge on their listings | — | 🏷️ Listed by Owner | 🤝 Listed by Broker |

A **seller** lists their own land; a **broker** lists land on behalf of clients. Both can manage only their own listings. Buyers see who they are dealing with through the badge: the `listed_by` column is set by a database trigger from the owner's role when a listing is created. The app has no permission to write it, and roles can't change after sign-up, so it can't be faked. Buyers can't read other users' profiles, which is why the role is copied onto the listing instead of looked up.

### Listings and images

- Validation runs in the form and again in the service, before any write: required fields, positive price and area, and coordinates in range and supplied in pairs.
- Photos go to the Supabase Storage bucket `landconnect-property-images`. If saving the image record fails after the upload, the uploaded file is deleted. A failed photo upload keeps the listing and shows a clear message.

### Maps and geolocation

- **Map screen** (`app/(app)/map.tsx`): every active listing with coordinates appears as a price pin. Tapping a pin shows a card that opens the listing. The screen also reports how many listings have no location.
- **Property page:** listings with a location show an embedded map, "View on map" (opens the map screen centred on the listing) and "Directions".
- **Create/edit listing:** `LocationPicker` lets the owner tap the map to drop a pin or use "Use my current location" (`expo-location`, foreground permission only). The pin fills the latitude/longitude fields, which can still be typed by hand. Listings without a location still save and show a text fallback.
- **How it works:** `mapHtml.ts` builds a self-contained Leaflet page. Listing data is JSON-escaped before being embedded, so a listing title can't inject script. The page talks to React Native through `postMessage` (pin taps, map taps). React Native updates the page with `injectJavaScript`, so moving the pin doesn't reload the map.

### Messaging

- A conversation is always between two people and tied to a property. `start_conversation` reuses the existing conversation for the same pair and property, and a database lock prevents duplicates when someone double-taps.
- A conversation about a listing must include the listing's owner, and the listing must be active.
- New messages arrive through Supabase Realtime. Messages are de-duplicated by ID, so the copy shown immediately after sending and the realtime copy never both appear.
- History loads in pages, oldest at the top. Messages are trimmed, must not be empty and are capped at 5,000 characters, enforced both in the app and in the database.

### Audio and video calling

1. **Start:** the caller taps the phone or video icon in a chat. The app first asks for microphone (and camera) permission, then calls `start_call`. That checks both users are in the conversation and neither is already on a call, then creates a `ringing` call with its own LiveKit room name.
2. **Ring:** `IncomingCallListener` subscribes to Realtime inserts on `calls` for the signed-in user and opens the full-screen incoming-call screen with the caller's name and the call type. The receiver's phone plays a looping ringtone and vibrates; the caller hears a looping ringback tone (`useRingtone`, `expo-audio`). Both stop as soon as the call leaves the ringing state, and they play even with the iPhone silent switch on. When the app opens, it also catches up on calls that rang while it was closed.
3. **Accept or reject:** the receiver is asked for permissions *before* accepting, so a refusal never drops a connected call. `transition_call` enforces the allowed state changes: only the receiver can accept or reject, only the caller can cancel, and either side can end. Unanswered calls are cancelled after 40 seconds.
4. **Media:** on `accepted`, each side asks the `livekit-token` Edge Function for a token. It checks the user is a participant and the call is still active, then returns a 10-minute token for that call's room only. `CallRoom` joins with `@livekit/react-native`, publishes the microphone (and camera), and shows remote video full-screen with your own camera in a small corner view.
5. **In-call controls:** mute, camera on/off, flip camera, speaker/earpiece and end, plus a call timer. If the other person leaves the room (for example their app closes), the call ends.
6. **Privacy:** calls go entirely through LiveKit rooms tied to user IDs. No phone number is collected, stored or shown.

Calls that were left active (for example after an app crash) are cleaned up by `reconcileActiveCalls` and a database migration, so they never block a new call.

### Meeting rooms

- **Host:** the listing owner (seller or broker), via **Start meeting room** on their own listing.
- **Guests:** only people who already have a conversation with the host about that property. `open_meeting_room` rejects anyone else, so nobody can be pulled into a meeting by a stranger.
- There is one open room per property; inviting more people reuses it. Each new guest gets a chat message, and the chat shows a **Join meeting** banner. Open rooms are also listed under Menu → Meeting rooms.
- **Ringing guests:** each member row has a `last_rung_at` time. It is set when someone is invited, and again by `ring_meeting` (host only) when the host joins the room or taps **Ring again**. `MeetingRingListener` receives that change through Realtime and opens a full-screen **Incoming meeting** screen with the host's name, the property, a ringtone, vibration and **Join / Decline**. Rings older than a minute are ignored, a guest already on that meeting's screen isn't rung twice, and unanswered rings stop after 45 seconds.
- **In the room:** a grid of participants with the speaker highlighted, plus mute, camera, flip, speaker and leave. The host can invite more people or **End for everyone**. Ending closes the room, guests are disconnected through Realtime, and no new tokens are issued.

### Privacy and access control

- **No contact details:** profiles store only name and role. Email is used for login and is never shown to other users. Phone numbers are never collected.
- **Who can see names:** a user can see another user's name only if they share a conversation or a meeting room.
- **Locked-down tables:** changes to conversations, calls and meeting rooms go only through server-side functions that check identity, so clients can't insert or alter those rows directly. Messages can't be edited or deleted, or sent as someone else.
- **Inactive listings:** paused or sold listings are hidden from Discover and can't be contacted.

---

## Technical decisions and challenges

| Decision | Why |
|---|---|
| **Supabase instead of a custom FastAPI/Node server** | Auth, PostgreSQL, Realtime, Storage and serverless functions in one service, so a 5-day prototype could focus on features. Authorization lives in **PostgreSQL RLS and RPCs**, so it holds even if someone bypasses the app. |
| **LiveKit for calls** | A managed WebRTC SFU with an official React Native SDK and Expo config plugin. It handles NAT traversal and TURN, and the same rooms serve both 1-to-1 calls and group meetings. API secrets never reach the app; tokens come from an Edge Function. |
| **Call state in Postgres, media in LiveKit** | Ringing, accepting and ending are database records pushed over Realtime, which makes them reliable, testable and visible to both phones. LiveKit carries only the media. |
| **OpenStreetMap + Leaflet in a WebView** | No Google Maps API key or billing setup; works on Android, iOS and web from one implementation. Trade-off: the map is a web view and its tiles need a network connection. |
| **Expo development builds (not Expo Go)** | LiveKit, WebRTC, WebView, location and audio playback need native modules. Permissions are declared through config plugins in `app.json` (Continuous Native Generation). |
| **Expo Router, feature folders** | File-based routes in `app/`; business logic in `src/features/*` services so it can be unit-tested without the UI. |

**Challenges and how they were solved**

1. **Calls dropping on Android.** Microphone and camera permission was requested only after the call connected, and a refusal ended the call immediately. Permissions are now requested before placing or accepting a call, and Android's "Don't ask again" case shows an **Open Settings** shortcut (`src/features/calling/callPermissions.ts`).
2. **Race conditions in calls:** double taps, both sides acting at once, duplicate Realtime events and apps closing mid-call. These were solved with row locks and an explicit state machine in `transition_call`, a check that blocks a second active call, idempotent handling in the UI, a ring timeout and cleanup of stale calls.
3. **Duplicate conversations and messages.** An advisory lock in `start_conversation` stops duplicate chats, and messages are de-duplicated by ID across the optimistic and realtime copies.
4. **Role security.** Roles from sign-up metadata could have been edited afterwards. Column privileges and a trigger now make the role read-only after sign-up.
5. **The map in a scrolling form.** Dragging the map inside the listing form fought with the page scroll, so the form's scroll is paused while a finger is on the map.
6. **Microphone permission missing from the build.** Calls still couldn't use audio because Android never offered the microphone permission. The cause was the `expo-image-picker` config plugin set to `microphonePermission: false`, which doesn't just skip a prompt: it marks `RECORD_AUDIO` for *removal* from the Android manifest, overriding the permission declared for calls. It was found by inspecting the generated manifest (`npx expo config --type introspect`) and fixed by giving the plugin the call wording instead.
7. **Map tiles showing "API key required".** CARTO's free basemaps started requiring a key, so the map switched to OpenStreetMap's standard tile server, which needs none.
8. **No ringing.** Calls and meeting invites were silent. Ringing is now driven by the call or meeting state, so it starts and stops in exactly one place, and meeting rings travel over Realtime as a timestamp on the guest's membership row.
9. **Testing authorization realistically.** The real migrations run on a local Postgres with a small Supabase stand-in, and every check runs as the acting user (`npm run test:db`).

---

## Known limitations

- **No push notifications:** calls and meeting invites ring, and messages arrive in realtime, while the app is open (calls that rang while it was closed are picked up on the next launch). The app doesn't ring when it is fully closed; that would need push notifications (FCM/APNs) or native call integration (ConnectionService/CallKit).
- **Maps** need a network connection for tiles. There is no address search or geocoding yet; locations are set by pin or GPS.
- **Meeting rooms** are capped at 8 guests per invite, and in-room participant names come from the LiveKit token.
- **Calls and meetings in the web build** show a "use the mobile app" screen; native WebRTC is only bundled for Android and iOS.
- Removing existing photos while editing a listing and a favourites UI are not implemented (the `favorites` table and its access rules already exist).
- **Email verification is disabled.** Supabase's built-in email service only allows about 2 emails per hour, so confirmation emails would block most sign-ups during testing. Accounts are therefore usable without confirming their email address. For production, add a custom SMTP provider (for example Resend, SendGrid or Amazon SES) and turn **Confirm email** back on.
- Demo accounts are seeded for review; delete them before any public launch.

---

## AI-assisted development

AI tools were used as development assistants throughout. The developer reviewed, tested and is responsible for all submitted code, and can explain its architecture and decisions.

| Tool | How it was used |
|---|---|
| **Claude (Claude Code)** | Implementation and debugging in the codebase: the LiveKit calling integration, call-permission and manifest microphone fixes, call and meeting ringing, the in-app maps and location picker, meeting rooms (SQL migration, RPCs, RLS, token function, screens), the Listed by Owner/Broker badge, Jest and SQL tests, and this documentation. |
| **ChatGPT** | Architecture discussions, debugging help, implementation guidance, code review and documentation. |
| **GitHub Copilot / Cursor** | Code completion and refactoring, where used. |

**How AI contributed**

- **Planning:** feature breakdown (see `docs/IMPLEMENTATION_PATCH_SERIES.md`), data model and RLS design, and choosing LiveKit and OpenStreetMap.
- **Implementation:** React Native screens, Supabase services, SQL migrations and RPCs, and the Edge Function.
- **Debugging:** native build and dependency issues, call race conditions, Android permission failures and type errors.
- **Testing:** missing edge cases (duplicate events, stale calls, unauthorized access), the SQL access-matrix tests and the manual verification checklist.
- **Documentation:** this README and the verification documents.

All AI-generated code was reviewed and run through type checks, lint, Jest and the database tests before being committed; device behaviour is checked with the manual verification list in `docs/MANUAL_VERIFICATION.md`.
