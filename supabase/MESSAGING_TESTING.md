# Messaging implementation notes and verification

## Automated Jest coverage

Messaging Jest tests cover:
- message validation (empty, whitespace, length boundary)
- message persistence input and trimmed content
- persistence error propagation
- history ordering and pagination boundary
- conversation RPC invocation and property context separation
- realtime conversation filter, event callback, and unsubscribe cleanup

Run `npm test -- --runInBand` and `npm run typecheck` after applying the patch.

## Apply migration

Run `supabase db push` against the intended Supabase project after reviewing the migration:
`202611240002_messaging.sql`.

## RLS verification (required; mocked tests do not prove RLS)

Use two real authenticated accounts, User A and User B, plus a third account User C:
1. A starts a conversation with B for an active property owned by B. Both participants can read the conversation and messages.
2. C cannot select the conversation, participant rows, or messages, and cannot insert a message into that conversation.
3. A cannot insert a message with B's `sender_id`.
4. Starting a conversation about a property must include that property's owner among the two participants.
5. A and B start conversations about Property A and Property B; the returned IDs must be different.
6. Repeat the same start request for the same pair/property from either account; the returned ID must be the same.
7. A user cannot start a conversation with themselves.

Use the Supabase client with each account's own session for these checks. Do not use the service-role key in the mobile app or in client tests.


## Initial scope

This version supports two participants per conversation. Participants are created atomically by `start_conversation`; no public participant-add operation is exposed. Messages are text-only, immutable, and capped at 5,000 characters. Call buttons are placeholders pending the LiveKit integration.
