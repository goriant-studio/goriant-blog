// Ronin wallets of the signed-in user (Sign in with Ronin, see auth.js).
//
//   GET    /api/wallets/me         { wallets: [{ address, chainId, primary }] }   (addresses lowercase)
//   POST   /api/wallets/link       { message, signature } → adds the wallet to the CURRENT account
//   DELETE /api/wallets/:address   removes the wallet (all chains)
//
// Why /link exists: the siwe plugin's /api/auth/siwe/verify ignores the current session and signs
// the browser in as the wallet's account (creating one if needed). An email/GitHub/Google user who
// wants their wallet on the same account must link it here first. Rows are written exactly like the
// plugin writes them ("walletAddress" + an "account" with providerId 'siwe', accountId
// '<checksum>:<chainId>'), so a later wallet sign-in finds this account.
// The nonce comes from POST /api/auth/siwe/nonce and is consumed the same way the plugin does.
import { Hono } from 'hono';
import { getAddress } from 'viem';
import { auth, hasRealEmail, SIWE_DOMAIN, siweEnabled } from './auth.js';
import { pool } from './db.js';
import { roninChain, verifyRoninMessage } from './ronin.js';
import { readJson, requireUser } from './util.js';

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const NONCE_RE = /^[a-zA-Z0-9]{8,250}$/;
const MAX_MESSAGE = 2000;

// Same parsing as better-auth/dist/plugins/siwe/parse-message.mjs (not exported by the package).
const HEADER_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)?(\S+) wants you to sign in with your Ethereum account:$/;
const FIELD_RE = /^([A-Za-z ]+): (.*)$/;
export function parseSiweMessage(message) {
  const lines = message.split(/\r?\n/);
  const out = { domain: lines[0]?.match(HEADER_RE)?.[1], address: lines[1]?.trim() };
  for (const line of lines) {
    const m = line.match(FIELD_RE);
    if (!m) continue;
    if (m[1] === 'Chain ID') out.chainId = Number(m[2]);
    else if (m[1] === 'Nonce') out.nonce = m[2];
    else if (m[1] === 'Expiration Time') out.expirationTime = m[2];
    else if (m[1] === 'Not Before') out.notBefore = m[2];
  }
  return out;
}
const normalizeDomain = (d) => {
  const s = d.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  const slash = s.indexOf('/');
  return slash === -1 ? s : s.slice(0, slash);
};

/** Serializes writes for one wallet address (any chain) so two links can't both pass the "taken" check. */
async function withWalletLock(address, fn) {
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock(hashtext('wallet:' || $1))", [address.toLowerCase()]);
    try {
      return await fn();
    } finally {
      await client.query("select pg_advisory_unlock(hashtext('wallet:' || $1))", [address.toLowerCase()]);
    }
  } finally {
    client.release();
  }
}

const walletsOf = async (userId) =>
  (
    await pool.query(
      `select lower(address) as address, "chainId" as chain_id, "isPrimary" as primary
       from "walletAddress" where "userId" = $1 order by "isPrimary" desc, "createdAt"`,
      [userId],
    )
  ).rows.map((r) => ({ address: r.address, chainId: Number(r.chain_id), primary: !!r.primary }));

export const wallets = new Hono();
wallets.use('*', requireUser);

wallets.get('/me', async (c) => c.json({ wallets: await walletsOf(c.get('user').id) }));

wallets.post('/link', async (c) => {
  if (!siweEnabled) return c.json({ error: 'not found' }, 404);
  const user = c.get('user');
  const b = await readJson(c);
  const message = b?.message;
  const signature = b?.signature;
  if (typeof message !== 'string' || !message || message.length > MAX_MESSAGE || typeof signature !== 'string' || !signature) {
    return c.json({ error: 'message and signature required' }, 400);
  }

  const m = parseSiweMessage(message);
  if (!NONCE_RE.test(m.nonce || '')) return c.json({ error: 'invalid_message' }, 401);
  const ctx = await auth.$context;
  // Consumed before anything else, like the plugin: a failed attempt needs a new nonce.
  if (!(await ctx.internalAdapter.consumeVerificationValue(`siwe:${m.nonce}`))) {
    return c.json({ error: 'invalid_or_expired_nonce' }, 401);
  }
  if (!ADDRESS_RE.test(m.address || '') || !m.domain || normalizeDomain(m.domain) !== normalizeDomain(SIWE_DOMAIN)) {
    return c.json({ error: 'invalid_message' }, 401);
  }
  if (m.chainId !== roninChain.id) return c.json({ error: 'wrong_chain', chainId: roninChain.id }, 401);
  const now = Date.now();
  if (m.expirationTime && now >= Date.parse(m.expirationTime)) return c.json({ error: 'message_expired' }, 401);
  if (m.notBefore && now < Date.parse(m.notBefore)) return c.json({ error: 'message_not_yet_valid' }, 401);
  const address = getAddress(m.address); // checksum, as the plugin stores it
  if (!(await verifyRoninMessage({ address, message, signature }))) return c.json({ error: 'invalid_signature' }, 401);

  return withWalletLock(address, async () => {
    const { rows } = await pool.query(
      'select "userId" as user_id, "chainId" as chain_id from "walletAddress" where lower(address) = lower($1)',
      [address],
    );
    if (rows.some((r) => r.user_id !== user.id)) return c.json({ error: 'wallet_taken' }, 409);
    if (!rows.some((r) => Number(r.chain_id) === roninChain.id)) {
      const hasPrimary = (await walletsOf(user.id)).some((w) => w.primary);
      await ctx.adapter.create({
        model: 'walletAddress',
        data: { userId: user.id, address, chainId: roninChain.id, isPrimary: !hasPrimary, createdAt: new Date() },
      });
      await ctx.internalAdapter.createAccount({ userId: user.id, providerId: 'siwe', accountId: `${address}:${roninChain.id}` });
    }
    return c.json({ wallets: await walletsOf(user.id) });
  });
});

wallets.delete('/:address', async (c) => {
  const user = c.get('user');
  const raw = c.req.param('address');
  if (!ADDRESS_RE.test(raw)) return c.json({ error: 'invalid address' }, 400);
  const address = getAddress(raw);

  return withWalletLock(address, async () => {
    const mine = await walletsOf(user.id);
    if (!mine.some((w) => w.address === address.toLowerCase())) return c.json({ error: 'not found' }, 404);
    // Wallet-only accounts must keep a way to sign in: another wallet or another provider.
    const others = new Set(mine.map((w) => w.address).filter((a) => a !== address.toLowerCase()));
    const { rows: [o] } = await pool.query(
      `select count(*)::int as n from account where "userId" = $1 and "providerId" <> 'siwe'`,
      [user.id],
    );
    if (!others.size && !o.n && !hasRealEmail(user.email)) return c.json({ error: 'last_login_method' }, 409);

    const db = await pool.connect();
    try {
      await db.query('begin');
      await db.query('delete from "walletAddress" where "userId" = $1 and lower(address) = lower($2)', [user.id, address]);
      await db.query(
        `delete from account where "userId" = $1 and "providerId" = 'siwe' and lower("accountId") like lower($2) || ':%'`,
        [user.id, address],
      );
      // Keep exactly one primary wallet when any remain.
      await db.query(
        `update "walletAddress" set "isPrimary" = true
         where id = (select id from "walletAddress" where "userId" = $1 order by "createdAt" limit 1)
           and not exists (select 1 from "walletAddress" where "userId" = $1 and "isPrimary")`,
        [user.id],
      );
      await db.query('commit');
    } catch (err) {
      await db.query('rollback').catch(() => {});
      throw err;
    } finally {
      db.release();
    }
    return c.json({ wallets: await walletsOf(user.id) });
  });
});
