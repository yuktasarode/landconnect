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
| **Authentication & roles** | Email/password sign-up and login, persistent sessions, Buyer / Seller / Broker roles chosen at sign-up. The role can't be changed from the app afterwards (a database trigger enforces this). |
| **Community / listings** | Discover page with photos, price, area, type and location; text search and property-type filters; property detail page with photo gallery. |
| **Listing management** | Sellers and brokers create, edit, pause/reactivate and manage their own listings with up to 8 photos, price, area, description and map location. Buyers cannot list. |
| **Maps & geolocation** | Full-screen map of all listings with price pins; embedded map on each property; tap-to-pin and "use my current location" when creating/editing a listing; "Directions" hands off to the phone's maps app. |
| **Messaging** | WhatsApp-style chats tied to a property, delivered in realtime, with persistent history and pagination. |
| **Meeting rooms** | A listing owner opens a group audio/video room for a property and invites the buyers/brokers who have messaged them about it. |
| **Audio & video calling** | Start audio or video calls from a chat; the receiver gets a full-screen incoming-call screen; accept, reject, cancel or end; mute, camera on/off, camera flip, speaker/earpiece. |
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
3. In the chat, tap the **phone** or **video** icon. Phone A shows the incoming call. Accept, then try mute, camera off/on and flip, and end the call.
4. Tap the **map** icon on Discover to browse listings geographically.
5. As the seller, open your listing and tap **Start meeting room**, invite the buyer (and the broker if they have also messaged), then everyone taps **Join meeting**.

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

```bash
cp .env.example .env
```

| Variable | Where to find it |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Same page (the public anon key) |

Only public values go in the app. LiveKit secrets stay on the server (step 4).

### 3. Database

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

This applies every migration in `supabase/migrations` in order: profiles and roles → marketplace and storage → messaging → calling → grants and privileges → demo seed data → meeting rooms.

### 4. LiveKit token function

```bash
npx supabase secrets set LIVEKIT_URL=wss://<your-project>.livekit.cloud \
  LIVEKIT_API_KEY=<key> LIVEKIT_API_SECRET=<secret>
npx supabase functions deploy livekit-token
```

### 5. Run the app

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

EAS prints a download link and QR code when the build finishes. Install the APK on Android (allow "install unknown apps"). Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the EAS environment that matches the profile (`npx eas-cli@latest env:create`) so the build can reach Supabase.

---

## Testing

```bash
npm test              # Jest: 243 unit/component/workflow tests
npm run typecheck     # TypeScript
npm run lint          # ESLint (expo lint)
npm run test:db       # applies all migrations to a throwaway local Postgres and runs the SQL tests
npm run test:supabase # integration tests against a real Supabase project (uses .env)
```

- **Jest** covers auth validation, role permissions, listing validation, messaging (deduplication, pagination, failures), the call lifecycle (every transition, duplicate events, stale calls, ring timeout), call permissions, map data handling (marker conversion, event parsing, HTML escaping) and meeting-room services.
- **`test:db`** runs the real migrations and RLS policies on a local Postgres. It checks a 235-cell role × table access matrix, the messaging and calling flows (including outsiders trying to read or join), meeting-room rules (only the owner can host, only people who messaged them can be invited, uninvited users see nothing) and the demo seed data.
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
│       open_meeting_room · close_meeting_room                  │               │ (10 min)
│ Realtime: messages · calls · meeting_rooms                    │      ┌────────┴────────┐
│ Storage: landconnect-property-images                          │─────▶│ Edge Function   │
└───────────────────────────────────────────────────────────────┘      │ livekit-token   │
                                                                        └─────────────────┘
Maps: OpenStreetMap tiles rendered by Leaflet inside react-native-webview.
```

### Code layout

| Path | Contents |
|---|---|
| `app/` | Expo Router routes. `(auth)/` holds welcome, login and signup. `(app)/` holds the signed-in screens; its `_layout.tsx` guards the session and mounts the incoming-call listener. |
| `src/features/auth` | `AuthProvider` (session + profile state), auth service, role permissions |
| `src/features/marketplace` | Listing service (CRUD, validation, image upload with rollback), `PropertyCard` |
| `src/features/propertyLocation` | Coordinate validation, Leaflet page builder (`mapHtml.ts`), `PropertyMap`, `LocationPicker` |
| `src/features/messaging` | Conversation and message services (realtime, pagination), chat components |
| `src/features/calling` | Call service (lifecycle RPCs, realtime, stale-call reconcile), `CallRoom` (LiveKit), `IncomingCallListener`, `callPermissions` |
| `src/features/meetings` | Meeting-room service and the group `MeetingRoom` (LiveKit) |
| `supabase/migrations` | Schema, RLS, RPCs, grants and seed data, applied in filename order |
| `supabase/functions/livekit-token` | Issues LiveKit tokens after checking call or meeting membership |
| `supabase/tests` | SQL tests run by `npm run test:db` |

---

## Feature implementation notes

### Authentication and roles

- Supabase Auth with email/password. Sessions persist through AsyncStorage and are restored on launch.
- The role is picked at sign-up and copied into `profiles.role` by the `handle_new_user` trigger. Unknown values fall back to Buyer.
- Clients can update only `profiles.full_name`. Column privileges block role changes, so nobody can upgrade themselves to Seller or Broker.
- Only Sellers and Brokers can insert listings. This is enforced by RLS, not just hidden in the UI. Only owners can edit, change status or delete.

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
2. **Ring:** `IncomingCallListener` subscribes to Realtime inserts on `calls` for the signed-in user and opens the full-screen incoming-call screen with the caller's name and the call type. When the app opens, it also catches up on calls that rang while it was closed.
3. **Accept or reject:** the receiver is asked for permissions *before* accepting, so a refusal never drops a connected call. `transition_call` enforces the allowed state changes: only the receiver can accept or reject, only the caller can cancel, and either side can end. Unanswered calls are cancelled after 40 seconds.
4. **Media:** on `accepted`, each side asks the `livekit-token` Edge Function for a token. It checks the user is a participant and the call is still active, then returns a 10-minute token for that call's room only. `CallRoom` joins with `@livekit/react-native`, publishes the microphone (and camera), and shows remote video full-screen with your own camera in a small corner view.
5. **In-call controls:** mute, camera on/off, flip camera, speaker/earpiece and end, plus a call timer. If the other person leaves the room (for example their app closes), the call ends.
6. **Privacy:** calls go entirely through LiveKit rooms tied to user IDs. No phone number is collected, stored or shown.

Calls that were left active (for example after an app crash) are cleaned up by `reconcileActiveCalls` and a database migration, so they never block a new call.

### Meeting rooms

- **Host:** the listing owner (seller or broker), via **Start meeting room** on their own listing.
- **Guests:** only people who already have a conversation with the host about that property. `open_meeting_room` rejects anyone else, so nobody can be pulled into a meeting by a stranger.
- There is one open room per property; inviting more people reuses it. Each new guest gets a chat message, and the chat shows a **Join meeting** banner. Open rooms are also listed under Menu → Meeting rooms.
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
| **Expo development builds (not Expo Go)** | LiveKit, WebRTC, WebView and location need native modules. Permissions are declared through config plugins in `app.json` (Continuous Native Generation). |
| **Expo Router, feature folders** | File-based routes in `app/`; business logic in `src/features/*` services so it can be unit-tested without the UI. |

**Challenges and how they were solved**

1. **Calls dropping on Android.** Microphone and camera permission was requested only after the call connected, and a refusal ended the call immediately. Permissions are now requested before placing or accepting a call, and Android's "Don't ask again" case shows an **Open Settings** shortcut (`src/features/calling/callPermissions.ts`).
2. **Race conditions in calls:** double taps, both sides acting at once, duplicate Realtime events and apps closing mid-call. These were solved with row locks and an explicit state machine in `transition_call`, a check that blocks a second active call, idempotent handling in the UI, a ring timeout and cleanup of stale calls.
3. **Duplicate conversations and messages.** An advisory lock in `start_conversation` stops duplicate chats, and messages are de-duplicated by ID across the optimistic and realtime copies.
4. **Role security.** Roles from sign-up metadata could have been edited afterwards. Column privileges and a trigger now make the role read-only after sign-up.
5. **The map in a scrolling form.** Dragging the map inside the listing form fought with the page scroll, so the form's scroll is paused while a finger is on the map.
6. **Testing authorization realistically.** The real migrations run on a local Postgres with a small Supabase stand-in, and every check runs as the acting user (`npm run test:db`).

---

## Known limitations

- **No push notifications:** incoming calls and new messages appear in realtime while the app is open (calls that rang while it was closed are picked up on the next launch), but there are no push notifications when the app is closed.
- **Maps** need a network connection for tiles. There is no address search or geocoding yet; locations are set by pin or GPS.
- **Meeting rooms** are capped at 8 guests per invite, and in-room participant names come from the LiveKit token.
- **Calls and meetings in the web build** show a "use the mobile app" screen; native WebRTC is only bundled for Android and iOS.
- Removing existing photos while editing a listing and a favourites UI are not implemented (the `favorites` table and its access rules already exist).
- Demo accounts are seeded for review; delete them before any public launch.

---

## AI-assisted development

AI tools were used as development assistants throughout. The developer reviewed, tested and is responsible for all submitted code, and can explain its architecture and decisions.

| Tool | How it was used |
|---|---|
| **Claude (Claude Code)** | Implementation and debugging in the codebase: the LiveKit calling integration and call-permission fix, the in-app maps and location picker, meeting rooms (SQL migration, RPCs, RLS, token function, screens), Jest and SQL tests, and this documentation. |
| **ChatGPT** | Architecture discussions, debugging help, implementation guidance, code review and documentation. |
| **GitHub Copilot / Cursor** | Code completion and refactoring, where used. |

**How AI contributed**

- **Planning:** feature breakdown (see `docs/IMPLEMENTATION_PATCH_SERIES.md`), data model and RLS design, and choosing LiveKit and OpenStreetMap.
- **Implementation:** React Native screens, Supabase services, SQL migrations and RPCs, and the Edge Function.
- **Debugging:** native build and dependency issues, call race conditions, Android permission failures and type errors.
- **Testing:** missing edge cases (duplicate events, stale calls, unauthorized access), the SQL access-matrix tests and the manual verification checklist.
- **Documentation:** this README and the verification documents.

All AI-generated code was reviewed and run through type checks, lint, Jest and the database tests before being committed; device behaviour is checked with the manual verification list in `docs/MANUAL_VERIFICATION.md`.
