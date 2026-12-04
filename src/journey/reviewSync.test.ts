import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { bindProviderEmailAndSignIn, clearAuthSession, loadAuthSession, requestEmailVerificationCode, savePasswordWithCode, signInWithEmail, signInWithProvider, updateAuthProfile, verifyEmailCodeAndSignIn, verifyPasswordCode, type EmailCodePurpose } from '../lib/auth';
import { cashBalance, readCoinLedger, recordReviewCashReward, recordCashWithdrawal, settleCoinWorkout, type CoinLedger } from './coinRewards';
import { createLocalMileageService } from './localMileageTeams';
import { reviewStorageKey } from './reviewStorage';
import { getSceneContentRoute, RUN_SCENES, runSceneImage } from './runScenes';

const at = Date.parse('2026-12-03T12:00:00+08:00');

function previewAuthStorage(t: TestContext) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  return storage;
}

function issueCode(email: string, purpose: EmailCodePurpose) {
  const result = requestEmailVerificationCode(email, purpose);
  assert.ok(result.ok);
  return result.code;
}

test('password registration verifies email, keeps a single account and preserves the completed profile', async t => {
  const storage = previewAuthStorage(t);
  const email = 'returning@example.test';
  const password = 'demo-only-password';
  const code = issueCode(email, 'create-account');
  assert.equal(verifyEmailCodeAndSignIn(email, code).ok, false);
  const wrong = code === '000000' ? '000001' : '000000';
  assert.equal((await savePasswordWithCode(email, wrong, password, 'create-account')).ok, false);
  assert.equal((await savePasswordWithCode(email, code, 'short', 'create-account')).ok, false);
  const registration = await savePasswordWithCode(email, code, password, 'create-account');
  assert.ok(registration.ok && registration.user);
  assert.equal(registration.user.profileCompleted, false);
  assert.equal(registration.user.emailVerified, true);
  assert.equal(verifyPasswordCode(email, code, 'create-account').ok, false);
  assert.equal(requestEmailVerificationCode(email, 'create-account').ok, false);
  assert.match(storage.get('movevi_auth_accounts') ?? '', /pbkdf2-v1:[a-f0-9]{32}:[a-f0-9]{64}/);
  assert.ok(!storage.get('movevi_auth_accounts')?.includes(password));
  assert.ok(!storage.get('movevi_auth_user')?.includes('passwordHash'));
  assert.ok(updateAuthProfile(registration.user.id, { name: 'Returning Runner' }).ok);

  assert.equal((await signInWithEmail(email, 'wrong-password')).ok, false);
  for (const login of [() => verifyEmailCodeAndSignIn(email, issueCode(email, 'sign-in')), () => signInWithEmail(' RETURNING@EXAMPLE.TEST ', password)]) {
    clearAuthSession();
    const result = await login();
    assert.ok(result.ok);
    assert.equal(result.user.id, registration.user.id);
    assert.equal(result.user.profileCompleted, true);
    assert.equal(result.user.name, 'Returning Runner');
  }
});

test('a verified password reset invalidates earlier codes and the old password without signing in', async t => {
  previewAuthStorage(t);
  const email = 'recovery@example.test';
  assert.equal(requestEmailVerificationCode(email, 'reset-password').ok, false);
  const initial = await savePasswordWithCode(email, issueCode(email, 'create-account'), 'old-password', 'create-account');
  assert.ok(initial.ok && initial.user);
  clearAuthSession();

  const loginCode = issueCode(email, 'sign-in');
  const replaced = issueCode(email, 'reset-password');
  const reset = issueCode(email, 'reset-password');
  assert.equal(verifyPasswordCode(email, replaced, 'reset-password').ok, false);
  assert.equal(verifyPasswordCode(email, loginCode, 'reset-password').ok, false);
  assert.ok(verifyPasswordCode(email, reset, 'reset-password').ok);
  assert.deepEqual(await savePasswordWithCode(email, reset, 'new-password', 'reset-password'), { ok: true });
  assert.equal(verifyPasswordCode(email, reset, 'reset-password').ok, false);
  assert.equal(loadAuthSession(), null);
  assert.equal((await signInWithEmail(email, 'old-password')).ok, false);
  const login = await signInWithEmail(email, 'new-password');
  assert.ok(login.ok);
  assert.equal(login.user.id, initial.user.id);
});

test('expired email codes cannot create a password account', async t => {
  previewAuthStorage(t);
  t.mock.timers.enable({ apis: ['Date'], now: at });
  const email = 'expired@example.test';
  const code = issueCode(email, 'create-account');
  t.mock.timers.tick(10 * 60 * 1000);
  const result = await savePasswordWithCode(email, code, 'expired-demo-pass', 'create-account');
  assert.deepEqual(result, { ok: false, message: 'Your code expired. Request a new one.' });
  assert.equal(loadAuthSession(), null);
});

test('verified Apple, Google, and email sign-ins can use the same account', async t => {
  const storage = previewAuthStorage(t);
  const email = 'linked@example.test';
  const initial = verifyEmailCodeAndSignIn(email, issueCode(email, 'sign-in'));
  assert.ok(initial.ok);
  const appleCode = issueCode(email, 'bind:apple');
  assert.equal(bindProviderEmailAndSignIn('google', email, appleCode).ok, false);
  assert.equal(bindProviderEmailAndSignIn('apple', email, appleCode).ok, true);
  assert.equal(bindProviderEmailAndSignIn('google', email, issueCode(email, 'bind:google')).ok, true);
  for (const provider of ['apple', 'google'] as const) {
    const result = signInWithProvider(provider);
    assert.ok(result.ok);
    assert.equal(result.user.id, initial.user.id);
  }
  const other = 'other@example.test';
  assert.equal(bindProviderEmailAndSignIn('apple', other, issueCode(other, 'bind:apple')).ok, false);
  assert.ok((await savePasswordWithCode(email, issueCode(email, 'reset-password'), 'linked-password', 'reset-password')).ok);
  const login = await signInWithEmail(email, 'linked-password');
  assert.ok(login.ok);
  assert.equal(login.user.id, initial.user.id);
  assert.equal(JSON.parse(storage.get('movevi_auth_accounts') ?? '[]').length, 1);
});

test('wallets and PayPal bindings use separate account namespaces', () => {
  const values = new Map<string, string>();
  const wallet = recordReviewCashReward([], 'first-city:activation', 80, at);
  values.set(reviewStorageKey('movevi-coins', 'apple:alice'), JSON.stringify(wallet));
  values.set(reviewStorageKey('movevi-coins', 'apple:alice') + ':paypal', 'demo@example.com');
  assert.equal(cashBalance(readCoinLedger(values.get(reviewStorageKey('movevi-coins', 'apple:alice')) ?? null)), 80);
  assert.equal(cashBalance(readCoinLedger(values.get(reviewStorageKey('movevi-coins', 'email:bob')) ?? null)), 0);
  assert.equal(values.get(reviewStorageKey('movevi-coins', 'email:bob') + ':paypal'), undefined);
});

test('first-city and check-in cash share the withdrawal ledger and can only credit once', () => {
  let wallet = recordReviewCashReward([], 'first-city:firstRoute', 160, at);
  wallet = recordReviewCashReward(wallet, 'check-in:day:1', 20, at);
  assert.equal(recordReviewCashReward(wallet, 'first-city:firstRoute', 160, at + 1), wallet);
  assert.equal(cashBalance(wallet), 180);
  assert.equal(recordCashWithdrawal(wallet, '1.81', 'withdraw', at), wallet);
  wallet = recordCashWithdrawal(wallet, '1.00', 'withdraw', at);
  assert.equal(cashBalance(readCoinLedger(JSON.stringify(wallet))), 80);
  assert.equal(recordCashWithdrawal(wallet, '0.50', 'withdraw', at), wallet);
});

test('viewing or finishing a short playback does not award route coins', () => {
  const ledger: CoinLedger = [];
  const evidence = { id: 'run', cityId: 'tokyo', routeId: 'tokyo-route-1', routeName: 'Senso-ji', endedAt: at, plannedMeters: 3200 };
  assert.equal(settleCoinWorkout(ledger, { ...evidence, meters: 0, activeSeconds: 0 }), null);
  assert.equal(settleCoinWorkout(ledger, { ...evidence, meters: 500, activeSeconds: 300 })?.reward.route, 0);
  const earned = settleCoinWorkout(ledger, { ...evidence, meters: 3200, activeSeconds: 1200 });
  assert.equal(earned?.reward.route, 120);
  assert.ok(earned);
  assert.equal(settleCoinWorkout([earned], { ...evidence, meters: 3200, activeSeconds: 1200 }), null);
});

test('account-specific mileage previews do not share teams', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
  const alice = createLocalMileageService(storage, 'alice');
  alice.request({ action: 'create', target: { kind: 'city', id: 'tokyo' }, goalMeters: 6000 });
  assert.equal(createLocalMileageService(storage, 'alice').request().current?.target.id, 'tokyo');
  assert.equal(createLocalMileageService(storage, 'bob').request().current, undefined);
});

test('scene covers, playable catalog routes, and local playback media are present', () => {
  for (const scene of RUN_SCENES) for (const entry of scene.entries) {
    assert.ok(getSceneContentRoute(entry), entry.title);
    for (const size of ['cover', 'thumbnail'] as const) {
      assert.ok(existsSync(runSceneImage(entry, size).replace('./', 'public/')), entry.image);
    }
  }
  for (const asset of ['video/routes/panul-trail-demo.mp4', 'video/routes/panul-trail-demo.webp',
    'audio/review-weekend.wav', 'audio/review-desk-break.wav', 'audio/review-incline.wav']) {
    assert.ok(statSync(`public/${asset}`).size > 44, asset);
  }
});
