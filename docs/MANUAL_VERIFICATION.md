# LandConnect manual verification matrix

Run these checks against a development build with the test Supabase project configured. Mark each item only after observing it on-device.

## One-device checks
- [ ] App launches without a crash on Android.
- [ ] Signup validation blocks malformed email, short password, and missing name.
- [ ] Buyer signup creates a Buyer profile and session.
- [ ] Seller signup creates a Seller profile and session.
- [ ] Broker signup creates a Broker profile and session.
- [ ] Login with valid credentials works.
- [ ] Invalid credentials show an error without crashing.
- [ ] Relaunch restores the session.
- [ ] Logout clears the session and protected routes redirect.
- [ ] Buyer is blocked from creating listings.
- [ ] Seller creates a listing with text-only details.
- [ ] Seller creates a listing with photos and upload failures are surfaced.
- [ ] Seller edits a listing and values persist.
- [ ] Buyer discovers a listing and opens its details.
- [ ] Search results and no-results state are correct.
- [ ] Coordinate entry rejects invalid ranges and incomplete pairs.
- [ ] Valid coordinates open the external Maps link; missing coordinates show fallback.
- [ ] Profile and My Listings load, and logout works.

## Two independent users / devices
- [ ] Buyer and Seller are logged in independently.
- [ ] Buyer starts a property-linked conversation with Seller.
- [ ] Both users see the correct conversation participants and property.
- [ ] Buyer message is persisted and received by Seller in realtime.
- [ ] Seller reply is persisted and received by Buyer in realtime.
- [ ] Closing/reopening chat does not duplicate messages or subscriptions.
- [ ] Conversation history survives app restart.
- [ ] Another nonparticipant cannot read the conversation or its messages.
- [ ] Different properties produce separate conversations.

## Calling lifecycle and media
- [ ] Audio call initiation creates the call record.
- [ ] Video call initiation creates the call record.
- [ ] Receiver gets incoming-call UI.
- [ ] Receiver accepts; caller sees accepted status update.
- [ ] Receiver rejects; caller sees terminal status.
- [ ] Caller cancels before acceptance.
- [ ] Either participant ends an accepted call.
- [ ] Token endpoint returns credentials only to authorized call participants.
- [ ] Android camera permission can be granted/denied and denial is handled.
- [ ] Android microphone permission can be granted/denied and denial is handled.
- [ ] **After LiveKit media integration:** both users see and hear each other in a video call.
- [ ] **After LiveKit media integration:** mute/unmute and camera controls affect live media.
- [ ] **After LiveKit media integration:** disconnect/reconnect and hangup clean up media.

## Release verification
- [ ] Release APK builds.
- [ ] APK installs on a clean Android device.
- [ ] App opens and login works on installed APK.
- [ ] Marketplace and chat smoke tests pass on APK.
- [ ] Calling is demonstrated only to the extent implemented; do not claim live media before successful two-device verification.
- [ ] Demo video and README accurately describe known limitations.
