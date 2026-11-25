# LandConnect: Immediate Implementation Patch Series (Patches 1–9)

This document is the staged change specification for the immediate implementation work. It is intentionally **not a claim that these changes are already implemented**. Apply each patch stage separately, run its acceptance checks, and commit before proceeding.

The source snapshot reviewed is `landconnect-debug(1).zip`. The project snapshot has no installed dependencies in the review environment, so checks listed below must be run in the actual project checkout.

## Patch 1 — Stabilize tests and build

### Changes
- Restore a deterministic Jest environment and consistent Supabase mocks.
- Fix test failures before changing feature behavior.
- Keep test state isolated; reset mock database state, channels, and callbacks per test.
- Add/confirm scripts for tests, coverage, lint, and type-checking.
- Resolve TypeScript errors and remove stale or misleading tests.

### Acceptance
- `npm test -- --runInBand` passes.
- `npm run typecheck` passes.
- `npm run lint` passes or remaining lint issues are documented and non-blocking.
- No test silently skips a core workflow.

## Patch 2 — Authentication, profile lifecycle, and role provisioning

### Changes
- Validate name, email, and password consistently in the UI and service layer.
- Handle signup-without-session (email verification) and signup-with-session distinctly.
- Handle login errors without leaking backend internals to the UI.
- Ensure profile loading is race-safe when auth changes quickly or a component unmounts.
- Add a visible profile-load/retry/error state instead of treating a missing profile as an authenticated usable account.
- Keep role changes protected. Do **not** allow users to self-upgrade to Seller or Broker by editing client metadata.
- Document and implement a trusted Seller/Broker provisioning path (admin action or reviewed role-request workflow).
- Add tests for Buyer, Seller, Broker provisioning, unauthorized role changes, session restore, logout, and missing profile.

### Acceptance
- Signup/login/session restore/logout works.
- Profile is tied to the authenticated UUID.
- Role is not user-editable from the client.
- Seller and Broker provisioning has a documented trusted route.

## Patch 3 — Marketplace reliability and security

### Changes
- Centralize listing form validation and ensure it is applied before database writes.
- Validate coordinates when supplied; allow coordinates to be absent and render a fallback.
- Validate image picker result, MIME type, and upload response; surface upload failure.
- Roll back uploaded storage object if metadata insertion fails.
- Add loading, empty, retry, and error states to listing screens.
- Ensure edit/status/delete actions are owner-only in UI **and** database policies.
- Add tests for invalid values, missing optional fields, failed upload, failed database writes, and unauthorized operations.

### Acceptance
- Seller/Broker listing creation persists and appears in Discover for another account.
- Buyer cannot create a listing.
- Non-owner cannot edit or change status.
- Image failure leaves the property usable and gives a clear error.

## Patch 4 — Messaging reliability

### Changes
- Validate conversation and participant identifiers before operations.
- Ensure conversation creation RPC prevents duplicate property/user conversations as intended.
- Ensure message content validation trims whitespace and rejects empty content.
- Preserve deterministic history ordering and pagination.
- Prevent optimistic/realtime duplicate display by deduplicating on message ID.
- Handle realtime subscription status, cleanup, reconnect, and send failures.
- Add tests for duplicate events, failed sends, history pagination, unauthorized participants, separate property conversations, and cleanup after screen unmount.

### Acceptance
- Buyer sends; Seller receives; Seller replies; Buyer receives.
- Both messages persist and appear once after navigating away/back or app restart.
- Nonparticipants cannot read or send messages.

## Patch 5 — Calling lifecycle hardening (without RTC media)

### Changes
- Enforce allowed call state transitions and participant identity at the backend RPC.
- Handle duplicate realtime call events idempotently in UI.
- Handle accept/reject/cancel race conditions and stale ringing calls.
- Surface token endpoint failures and invalid credentials clearly.
- Ensure call listeners are cleaned up on user change/unmount.
- Add tests for every terminal state, invalid transition, duplicate event, stale call, and failure.

### Acceptance
- Lifecycle state tests pass.
- Call records and permissions are correct for both participants.
- This patch does **not** claim audio/video media is functional.

## Patch 6 — LiveKit audio/video integration (native build required)

### Changes
- Select and pin a LiveKit React Native SDK version compatible with the project's Expo/RN versions.
- Add native dependency/configuration and create a development build; do not rely on Expo Go if native modules require it.
- Configure Android microphone and camera permission declarations and runtime requests.
- Implement room connection using server-issued credentials only.
- Publish local microphone and camera tracks for requested call type.
- Render remote participant audio/video tracks.
- Implement mute, camera enable/disable, camera flip (when supported), participant/connection status, and disconnect cleanup.
- Connect SDK room lifecycle to the existing call record lifecycle.
- Never embed LiveKit API secrets in the mobile app; token generation remains server-side.
- Add component/service tests using SDK mocks plus a two-device test procedure.

### Acceptance
- Two separately authenticated Android clients join the same authorized room.
- Two-way audio works.
- Video works for video calls.
- Accept, reject, cancel, hangup, mute, camera toggle, and disconnect recovery work.
- A real device demonstration is recorded. Mock tests alone do not satisfy this gate.

## Patch 7 — Integrated maps and location selection (native build may be required)

### Changes
- Choose a map SDK compatible with the app's Expo/RN version and required API keys.
- Render a map in-app with property markers.
- Add a location selection/geotagging flow for listing creation/editing.
- Validate coordinate ranges and handle missing location gracefully.
- Allow property detail to open centered map/marker.
- Add tests for invalid/missing coordinates and map-marker data transformation.

### Acceptance
- User can choose or view a location in the app.
- Saved coordinates are persisted and shown correctly.
- Missing location does not crash or block otherwise valid listings.

## Patch 8 — Critical end-to-end coverage

Add an E2E test harness (preferred: Maestro for Android UI flows, with service integration tests retained). Do not label mocked service tests as device E2E.

### Required test IDs
- `E2E-AUTH-01`: Signup and profile creation.
- `E2E-AUTH-02`: Login and authenticated navigation.
- `E2E-AUTH-03`: Invalid login shows error.
- `E2E-AUTH-04`: Session restores after restart.
- `E2E-AUTH-05`: Logout and protected route denial.
- `E2E-ROLE-01`: Buyer cannot create listings.
- `E2E-ROLE-02`: Seller can create listings.
- `E2E-ROLE-03`: Broker can create/manage permitted listings.
- `E2E-LAND-01`: Seller creates property and it persists.
- `E2E-LAND-02`: Buyer discovers listing.
- `E2E-LAND-03`: Details fields/images render correctly.
- `E2E-LAND-04`: Owner edit persists.
- `E2E-LAND-05`: Non-owner edit denied.
- `E2E-LAND-06`: Search results and no-results state.
- `E2E-LAND-07`: Image upload and display.
- `E2E-MSG-01`: Buyer starts property-linked conversation.
- `E2E-MSG-02`: Buyer message reaches Seller in realtime.
- `E2E-MSG-03`: Seller reply reaches Buyer.
- `E2E-MSG-04`: History persists after app restart.
- `E2E-MSG-05`: Nonparticipant access denied.
- `E2E-MSG-06`: Separate properties create/use separate conversations.
- `E2E-MSG-07`: No duplicate messages/subscriptions after navigation.
- `E2E-CALL-01`: Caller initiates and receiver gets incoming-call UI.
- `E2E-CALL-02`: Receiver accepts and both join room.
- `E2E-CALL-03`: Audio works both directions.
- `E2E-CALL-04`: Video works both directions.
- `E2E-CALL-05`: Reject/cancel/hangup behavior.
- `E2E-CALL-06`: Mute/camera controls work.
- `E2E-CALL-07`: Failed connection and cleanup.
- `E2E-NAV-01`: Back navigation and route guards.
- `E2E-APP-01`: App handles network loss/recovery without crashing.

### Acceptance
- Automated tests run in a clean documented environment.
- Live backend E2E tests use dedicated test accounts and cleanup test data.
- Native RTC tests are executed on two devices/emulators with working media inputs.

## Patch 9 — Submission readiness

### Changes
- README: prerequisites, setup, environment variables, Supabase project setup, migration order, storage setup, run/build/test commands.
- Architecture overview: routes, features/services, Supabase, RLS, realtime, calling/token flow.
- Technical decisions and limitations.
- AI tools usage summary (accurate, no unsupported claims).
- Add screenshots and demo sequence.
- Build APK and document exact build/install instructions.
- Verify repository contains no secrets, local Supabase metadata, credentials, or private debug artifacts.

### Acceptance
- Fresh clone can be configured using README.
- APK installs and launches on Android.
- Demo video shows core workflows, especially a real audio/video call.
- Submission links are accessible.

## Manual test matrix (required)

| ID | Manual test | Pass criteria |
|---|---|---|
| MAN-01 | Fresh install / launch | App launches without crash |
| MAN-02 | Signup as test Buyer | Account/profile created and correct route opens |
| MAN-03 | Login/logout | Session behavior correct; protected screens inaccessible after logout |
| MAN-04 | Seller/Broker provisioning | Role is assigned through trusted flow; permissions match role |
| MAN-05 | Create listing | Valid listing persists and appears in Discover |
| MAN-06 | Edit listing | Owner changes persist; other user is denied |
| MAN-07 | Upload listing photos | Upload, metadata, and display work; failure is recoverable |
| MAN-08 | Search/filter | Correct matches and no-results state |
| MAN-09 | Property location | Map/marker or documented fallback works |
| MAN-10 | Buyer starts property chat | Correct property and participants are linked |
| MAN-11 | Two-device realtime chat | Message appears on other device promptly and only once |
| MAN-12 | App restart chat | Message history persists |
| MAN-13 | Incoming call | Receiver sees correct caller and call type |
| MAN-14 | Accept/reject/cancel | State and screens update correctly on both clients |
| MAN-15 | Audio call | Two-way audio is intelligible |
| MAN-16 | Video call | Local/remote video renders and controls work |
| MAN-17 | Call cleanup | End call leaves no active room or stale call screen |
| MAN-18 | Network interruption | App reports failure/reconnect and remains usable |
| MAN-19 | Android permissions denied | Graceful explanation and retry/settings path |
| MAN-20 | Release APK | APK installs and launches on target Android device |

## Execution rule

Do not mark a patch complete merely because it applies. For every patch: inspect the diff, run its targeted tests, run typecheck/lint where relevant, verify the acceptance criteria, commit, and then proceed. Mark device-dependent acceptance criteria as **Manual Verified** only after testing on the actual Android device(s).
