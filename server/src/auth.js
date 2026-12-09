import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { siwe } from 'better-auth/plugins';
import { pool } from './db.js';
import { roninChain, shortAddress, verifyRoninMessage } from './ronin.js';

const env = process.env;

// Any https://goriant.com or https://<sub>.goriant.com page may call the API.
export const ORIGIN_RE = /^https:\/\/([a-z0-9-]+\.)?goriant\.com$/;
const DEV_ORIGINS = ['http://localhost:4321', 'http://127.0.0.1:4321'];
export const isAllowedOrigin = (origin) =>
  !!origin && (ORIGIN_RE.test(origin) || (env.NODE_ENV !== 'production' && DEV_ORIGINS.includes(origin)));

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
    ipAddress: {
      ipAddressHeaders: ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'],
    },
  },
});
