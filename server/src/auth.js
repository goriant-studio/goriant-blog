import { betterAuth } from 'better-auth';
import { pool } from './db.js';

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
