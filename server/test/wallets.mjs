// Smoke test for Sign in with Ronin (siwe plugin) and /api/wallets.
// Needs a running API with a fresh DB and SIWE_ENABLED=1 (RONIN_NETWORK default: saigon):
//   API_URL=http://127.0.0.1:8795 node test/wallets.mjs
// Signs with random keys (plain wallets verify offline). The bad-signature cases fall back to the
// Ronin RPC once, so they take up to a few seconds without network.
import assert from 'node:assert/strict';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { createSiweMessage } from 'viem/siwe';

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';

/** Minimal cookie-keeping client. */
const client = () => {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text };
  };
};

const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${r.text}`);
  return r.json;
};
const status = (r, want, what) => assert.equal(r.status, want, `${what}: ${r.text}`);

const wallet = () => privateKeyToAccount(generatePrivateKey());
const nonce = async (http) => ok(await http('POST', '/api/auth/siwe/nonce', {}), 'nonce').nonce;

/** Signed SIWE payload for `account`; `over` replaces message fields (domain, chainId, ...). */
const signed = async (http, account, over = {}) => {
  const message = createSiweMessage({
    domain: 'goriant.com',
    address: account.address,
    statement: 'Sign in to goriant.com with your Ronin wallet.',
    uri: 'https://neon.goriant.com',
    version: '1',
    chainId: CHAIN_ID,
    nonce: over.nonce ?? (await nonce(http)),
    issuedAt: new Date(),
    ...over,
  });
  return { message, signature: await account.signMessage({ message }) };
};
const signIn = async (http, account, over) => http('POST', '/api/auth/siwe/verify', await signed(http, account, over));
const me = async (http) => (await http('GET', '/api/auth/get-session')).json?.user ?? null;

// config + guards
const siweConfig = ok(await client()('GET', '/api/config'), 'config').siwe;
assert.ok(siweConfig, 'SIWE_ENABLED=1 expected');
assert.equal(siweConfig.domain, 'goriant.com');
const CHAIN_ID = siweConfig.chainId;
assert.ok([202601, 2020].includes(CHAIN_ID));
status(await client()('GET', '/api/wallets/me'), 401, 'wallets/me signed out');
status(await client()('POST', '/api/auth/siwe/nonce', { address: '0x' }), 400, 'nonce body must be empty');

// 1. new wallet → new account, short name, placeholder email, primary wallet
const w1 = wallet();
const p1 = client();
const r1 = ok(await signIn(p1, w1), 'sign in w1');
const u1 = await me(p1);
assert.equal(u1.id, r1.user.id);
assert.equal(u1.name, `${w1.address.slice(0, 6)}…${w1.address.slice(-4)}`.toLowerCase());
assert.ok(u1.email.toLowerCase().endsWith('@wallet.goriant.com'), u1.email);
assert.deepEqual(ok(await p1('GET', '/api/wallets/me'), 'me w1').wallets, [
  { address: w1.address.toLowerCase(), chainId: CHAIN_ID, primary: true },
]);

// 2. same wallet again, new browser → same account
const p1b = client();
assert.equal(ok(await signIn(p1b, w1), 'sign in w1 again').user.id, u1.id);

// 3. rejected messages
const reuse = await signed(p1b, w1);
ok(await p1b('POST', '/api/auth/siwe/verify', reuse), 'first use');
status(await p1b('POST', '/api/auth/siwe/verify', reuse), 401, 'nonce reuse');
const badSig = await signed(p1b, w1);
badSig.signature = (await w1.signMessage({ message: 'something else' }));
status(await p1b('POST', '/api/auth/siwe/verify', badSig), 401, 'wrong signature');
status(await signIn(client(), w1, { chainId: 1 }), 401, 'wrong chain');
status(await signIn(client(), w1, { domain: 'evil.example' }), 401, 'wrong domain');
status(await signIn(client(), w1, { domain: 'neon.goriant.com' }), 401, 'subdomain is not the SIWE domain');
status(await signIn(client(), w1, { expirationTime: new Date(Date.now() - 1000) }), 401, 'expired');
status(
  await client()('POST', '/api/auth/siwe/verify', { ...(await signed(client(), w1, { nonce: 'neverissued123' })) }),
  401,
  'unknown nonce',
);

// 4. email user links a wallet, then signs in with it → same account
const alice = client();
const A = ok(await alice('POST', '/api/auth/sign-up/email', { email: 'alice-w@example.com', password: 'password-123', name: 'Alice' }), 'sign up A').user.id;
const w2 = wallet();
status(await client()('POST', '/api/wallets/link', await signed(alice, w2)), 401, 'link signed out');
status(await alice('POST', '/api/wallets/link', await signed(alice, w2, { chainId: 1 })), 401, 'link wrong chain');
status(await alice('POST', '/api/wallets/link', await signed(alice, w2, { domain: 'evil.example' })), 401, 'link wrong domain');
const linkPayload = await signed(alice, w2);
assert.deepEqual(ok(await alice('POST', '/api/wallets/link', linkPayload), 'link w2').wallets, [
  { address: w2.address.toLowerCase(), chainId: CHAIN_ID, primary: true },
]);
status(await alice('POST', '/api/wallets/link', linkPayload), 401, 'link nonce reuse');
ok(await alice('POST', '/api/wallets/link', await signed(alice, w2)), 'link same wallet twice is a no-op');
assert.equal(ok(await alice('GET', '/api/wallets/me'), 'me A').wallets.length, 1);
const pw2 = client();
assert.equal(ok(await signIn(pw2, w2), 'sign in w2').user.id, A, 'wallet sign-in finds the linked email account');
assert.equal((await me(pw2)).email, 'alice-w@example.com');

// 5. a wallet belongs to one account only
const bob = client();
ok(await bob('POST', '/api/auth/sign-up/email', { email: 'bob-w@example.com', password: 'password-123', name: 'Bob' }), 'sign up B');
status(await bob('POST', '/api/wallets/link', await signed(bob, w2)), 409, 'w2 taken by Alice');
status(await bob('POST', '/api/wallets/link', await signed(bob, w1)), 409, 'w1 taken by wallet account');

// 6. unlink
status(await p1('DELETE', `/api/wallets/${w1.address}`), 409, 'wallet-only account keeps its last wallet');
status(await alice('DELETE', `/api/wallets/${w1.address}`), 404, 'not my wallet');
status(await alice('DELETE', '/api/wallets/nope'), 400, 'bad address');
assert.deepEqual(ok(await alice('DELETE', `/api/wallets/${w2.address.toLowerCase()}`), 'unlink w2').wallets, []);
const pw2b = client();
assert.notEqual(ok(await signIn(pw2b, w2), 'sign in w2 after unlink').user.id, A, 'unlinked wallet gets its own account');

// 7. wallet-only account with a second wallet may drop the first; primary moves
const w3 = wallet();
ok(await p1('POST', '/api/wallets/link', await signed(p1, w3)), 'link w3 to wallet account');
const after = ok(await p1('DELETE', `/api/wallets/${w1.address}`), 'unlink w1').wallets;
assert.deepEqual(after, [{ address: w3.address.toLowerCase(), chainId: CHAIN_ID, primary: true }]);
assert.equal(ok(await signIn(client(), w3), 'sign in w3').user.id, u1.id);

// 8. wallet accounts never get email
const fol = ok(await p1('PUT', '/api/follows/all', { email: true }), 'follow all');
assert.equal(fol.email, false);
assert.equal(ok(await p1('GET', '/api/follows'), 'follows').email_available, false);
assert.equal(ok(await alice('PUT', '/api/follows/all', { email: true }), 'alice follow').email, true);

console.log('wallets test passed');
