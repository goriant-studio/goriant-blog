import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { siwe } from 'better-auth/plugins';
import { pool } from './db.js';
import { roninChain, shortAddress, verifyRoninMessage } from './ronin.js';

const env = process.env;

// Pages that may call the API with credentials: the site and the game subdomains actually in use.
// Not every *.goriant.com: a forgotten or taken-over subdomain must not get credentialed CORS.
// ALLOWED_ORIGINS (comma list of exact origins) replaces the default list, e.g. when a game moves.
const DEFAULT_ORIGINS = [
  'https://goriant.com',
  'https://www.goriant.com',
  'https://api.goriant.com',
  'https://neon.goriant.com',
  'https://hearth.goriant.com',
  'https://quantum.goriant.com',
  'https://rpg.goriant.com',
  'https://your-city.goriant.com',
];
export const ALLOWED_ORIGINS = new Set(
  env.ALLOWED_ORIGINS
    ? env.ALLOWED_ORIGINS.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)
    : DEFAULT_ORIGINS,
);
const DEV_ORIGINS = ['http://localhost:4321', 'http://127.0.0.1:4321'];
export const isAllowedOrigin = (origin) =>
  !!origin && (ALLOWED_ORIGINS.has(origin) || (env.NODE_ENV !== 'production' && DEV_ORIGINS.includes(origin)));

const socialProviders = {};
if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET };
}
if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
}

// Sign in with a Ronin wallet (SIWE / EIP-4361). Off unless SIWE_ENABLED=1: the plugin is always
// registered (so migrate.js always creates its "walletAddress" table), and index.js answers 404 on
// /api/auth/siwe/* while the flag is off.
// Every page (goriant.com and *.goriant.com games) signs messages for the single domain below:
// the plugin compares it exactly. The plugin does not check the chain id, so verifyMessage does.
// Wallet accounts get a placeholder email @WALLET_EMAIL_DOMAIN; never send mail there (see hasRealEmail).
export const SIWE_DOMAIN = 'goriant.com';
export const WALLET_EMAIL_DOMAIN = 'wallet.goriant.com';
export const siweEnabled = env.SIWE_ENABLED === '1';
export const hasRealEmail = (email) => !!email && !email.toLowerCase().endsWith(`@${WALLET_EMAIL_DOMAIN}`);
export const newSiweNonce = async () => randomBytes(16).toString('hex');

const plugins = [
  siwe({
    domain: SIWE_DOMAIN,
    emailDomainName: WALLET_EMAIL_DOMAIN,
    anonymous: true,
    getNonce: newSiweNonce,
    verifyMessage: async ({ message, signature, address, chainId }) =>
      chainId === roninChain.id && verifyRoninMessage({ address, message, signature }),
    // Only used when a new account is created: default name is the short address, not all 42 chars.
    ensLookup: async ({ walletAddress }) => ({ name: shortAddress(walletAddress), avatar: '' }),
  }),
];

// Banned players cannot sign in with a password or edit their account; elsewhere sessionOf (util.js)
// already treats them as guests. /update-user may only change `name`, with the same rule as PATCH /api/users/me:
// the avatar comes from the login provider and the site never sets it (an arbitrary URL would let anyone
// make every viewer's browser fetch a tracking image).
const isBanned = async (userId) =>
  !!userId && (await pool.query('select 1 from user_bans where user_id = $1', [userId])).rowCount > 0;
const guardAuthRequests = createAuthMiddleware(async (ctx) => {
  if (ctx.path === '/sign-in/email') {
    const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
    const { rows: [u] } = email
      ? await pool.query('select id from "user" where lower(email) = $1 limit 1', [email])
      : { rows: [] };
    if (await isBanned(u?.id)) throw new APIError('FORBIDDEN', { message: 'account banned' });
    return;
  }
  if (ctx.path !== '/update-user') return;
  const session = await getSessionFromCtx(ctx);
  if (!session) return; // the endpoint answers 401 itself
  if (await isBanned(session.user.id)) throw new APIError('FORBIDDEN', { message: 'account banned' });
  const body = ctx.body ?? {};
  const extra = Object.keys(body).filter((k) => k !== 'name');
  if (extra.length) throw new APIError('BAD_REQUEST', { message: `cannot change: ${extra.join(', ')}` });
  if ('name' in body) {
    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    if (!name || [...name].length > 40 || /[\u0000-\u001F\u007F]/.test(name)) {
      throw new APIError('BAD_REQUEST', { message: 'name must be 1-40 characters' });
    }
    return { context: { body: { ...body, name } } };
  }
});

// Social (OAuth) providers only: the site renders one redirect button per entry. SIWE is reported separately.
export const enabledProviders = Object.keys(socialProviders);

export const auth = betterAuth({
  database: pool,
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  basePath: '/api/auth',
  trustedOrigins: (request) => {
    const origin = request?.headers.get('origin');
    return isAllowedOrigin(origin) ? [origin] : ['https://goriant.com'];
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  socialProviders,
  plugins,
  hooks: { before: guardAuthRequests },
  session: {
    expiresIn: 60 * 60 * 24 * 60, // 60 days
    updateAge: 60 * 60 * 24, // refresh daily
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    // Share the session cookie across goriant.com and all *.goriant.com game subdomains.
    crossSubDomainCookies: env.COOKIE_DOMAIN
      ? { enabled: true, domain: env.COOKIE_DOMAIN }
      : { enabled: false },
    // Only X-Real-IP: nginx sets it (from CF-Connecting-IP, Cloudflare ranges only) and overwrites client values.
    ipAddress: {
      ipAddressHeaders: ['x-real-ip'],
    },
  },
});
