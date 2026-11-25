import 'dotenv/config';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

assert(SUPABASE_URL, 'Missing EXPO_PUBLIC_SUPABASE_URL');
assert(SUPABASE_ANON_KEY, 'Missing EXPO_PUBLIC_SUPABASE_ANON_KEY');

const timestamp = Date.now();

const userA = {
  email: `landconnect-test-a-${timestamp}@gmail.com`,
  password: `TestPasswordA-${timestamp}!`,
  name: 'Integration Test User A',
};

const userB = {
  email: `landconnect-test-b-${timestamp}@gmail.com`,
  password: `TestPasswordB-${timestamp}!`,
  name: 'Integration Test User B',
};

// Separate persistent storage for User A and User B.
const storageA = new Map();
const storageB = new Map();

function createStorage(map) {
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

const testStorageA = createStorage(storageA);
const testStorageB = createStorage(storageB);

function createTestClient(storage) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function logPass(message) {
  console.log(`✅ ${message}`);
}

function logTest(message) {
  console.log(`\n🧪 ${message}`);
}

async function run() {
  const clientA = createTestClient(testStorageA);
  const clientB = createTestClient(testStorageB);

  let userAId;
  let userBId;

  console.log('\n======================================');
  console.log(' LandConnect Supabase Integration Tests');
  console.log('======================================');

  // --------------------------------------------------
  // 1. Signup User A
  // --------------------------------------------------
  logTest('Signup User A');

  const { data: signupA, error: signupAError } =
    await clientA.auth.signUp({
      email: userA.email,
      password: userA.password,
      options: {
        data: {
          full_name: userA.name,
          role: 'buyer',
        },
      },
    });

  assert.ifError(signupAError);
  assert.ok(signupA.user, 'Signup should return a user');

  userAId = signupA.user.id;

  logPass(`User A created (${userAId})`);

  // --------------------------------------------------
  // 2. Signup User B
  // --------------------------------------------------
  logTest('Signup User B');

  const { data: signupB, error: signupBError } =
    await clientB.auth.signUp({
      email: userB.email,
      password: userB.password,
      options: {
        data: {
          full_name: userB.name,
          role: 'seller',
        },
      },
    });

  assert.ifError(signupBError);
  assert.ok(signupB.user, 'Signup should return a user');

  userBId = signupB.user.id;

  logPass(`User B created (${userBId})`);

  // --------------------------------------------------
  // 3. Verify signup sessions
  // --------------------------------------------------
  logTest('Signup session');

  assert.ok(
    signupA.session,
    'User A should have a session. Disable email confirmation in test Auth settings if needed.'
  );

  assert.ok(signupB.session, 'User B should have a session');

  logPass('Signup returned authenticated sessions');

  // --------------------------------------------------
  // 4. Verify real profile creation
  // --------------------------------------------------
  logTest('Database profile creation');

  const { data: profileA, error: profileAError } =
    await clientA
      .from('profiles')
      .select('*')
      .eq('id', userAId)
      .single();

  assert.ifError(profileAError);
  assert.ok(profileA, 'Profile A should exist');
  assert.equal(profileA.id, userAId);

  logPass('User A profile exists in database');
  logPass('Profile ID matches Auth user ID');

  const { data: profileB, error: profileBError } =
    await clientB
      .from('profiles')
      .select('*')
      .eq('id', userBId)
      .single();

  assert.ifError(profileBError);
  assert.ok(profileB, 'Profile B should exist');
  assert.equal(profileB.id, userBId);

  logPass('User B profile exists in database');

  // --------------------------------------------------
  // 5. Verify default role
  // --------------------------------------------------
  logTest('Default Buyer role');

  assert.equal(
    profileA.role,
    'buyer',
    `Expected buyer role, received: ${profileA.role}`
  );

  assert.equal(profileB.role, 'seller', 'User B should be created with the selected Seller role');

  logPass('Signup role metadata is persisted for Buyer and Seller accounts');

  // --------------------------------------------------
  // 6. Verify session persistence
  // --------------------------------------------------
  logTest('Session persistence');

  // Reinitialize the client while retaining the same storage.
  const restoredClientA = createTestClient(testStorageA);

  const { data: restoredSession, error: restoredSessionError } =
    await restoredClientA.auth.getSession();

  assert.ifError(restoredSessionError);
  assert.ok(
    restoredSession.session,
    'Session should be recoverable after client reinitialization'
  );

  assert.equal(
    restoredSession.session.user.id,
    userAId,
    'Recovered session should belong to User A'
  );

  logPass('Session recovered after client reinitialization');

  // --------------------------------------------------
  // 7. RLS isolation
  // --------------------------------------------------
  logTest('RLS isolation');

  // User A attempts to read User B's protected profile.
  const { data: crossUserProfile, error: crossUserError } =
    await restoredClientA
      .from('profiles')
      .select('*')
      .eq('id', userBId);

  assert.ifError(crossUserError);

  assert.equal(
    crossUserProfile?.length ?? 0,
    0,
    'User A should not be able to read User B profile'
  );

  logPass('User A cannot read User B profile');

  // --------------------------------------------------
  // 8. Role escalation protection
  // --------------------------------------------------
  logTest('Role security');

  // Attempt to promote User A to admin.
  const { error: roleUpdateError } =
    await restoredClientA
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', userAId);

  // An RLS policy may reject the request, or silently affect zero rows.
  // Both are acceptable if the role cannot actually be changed.

  if (roleUpdateError) {
    console.log(
      `ℹ️ Role update rejected: ${roleUpdateError.message}`
    );
  }

  const { data: roleCheck, error: roleCheckError } =
    await restoredClientA
      .from('profiles')
      .select('role')
      .eq('id', userAId)
      .single();

  assert.ifError(roleCheckError);

  assert.equal(
    roleCheck.role,
    'buyer',
    'User must not be able to elevate their role to admin'
  );

  logPass('User cannot elevate their role to admin');

  // --------------------------------------------------
  // 9. Logout and session removal
  // --------------------------------------------------
  logTest('Logout');

  const { error: logoutError } =
    await restoredClientA.auth.signOut();

  assert.ifError(logoutError);

  const { data: afterLogout, error: afterLogoutError } =
    await restoredClientA.auth.getSession();

  assert.ifError(afterLogoutError);

  assert.equal(
    afterLogout.session,
    null,
    'Session should no longer exist after logout'
  );

  logPass('Logout succeeded');
  logPass('Session removed');

  // --------------------------------------------------
  // Summary
  // --------------------------------------------------
  console.log('\n======================================');
  console.log(' ALL INTEGRATION TESTS PASSED 🎉');
  console.log('======================================');
  console.log('User A:', userA.email);
  console.log('User B:', userB.email);
  console.log('======================================');
}

run().catch((error) => {
  console.error('\n❌ INTEGRATION TEST FAILED');
  console.error(error);
  process.exitCode = 1;
});
