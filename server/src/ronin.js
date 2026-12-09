// Ronin chain config + signature check for "Sign in with Ronin" (Better Auth siwe plugin and /api/wallets).
//
//   RONIN_NETWORK  'saigon' (default) or 'mainnet'
//   RONIN_RPC_URL  RPC override. star is blocked by Cloudflare on saigon-testnet.roninchain.com,
//                  so prod uses https://ronin-saigon.drpc.org for Saigon.
//
// Keep chain ids in sync with neon-survivor/server/web3/chain.js (Saigon moved to 202601 with the L2 switch).
import { createPublicClient, defineChain, http, verifyMessage as verifyEoaMessage } from 'viem';

const NETWORKS = {
  saigon: { id: 202601, name: 'Ronin Saigon Testnet', rpcUrl: 'https://saigon-testnet.roninchain.com/rpc', testnet: true },
  mainnet: { id: 2020, name: 'Ronin', rpcUrl: 'https://api.roninchain.com/rpc', testnet: false },
};

const network = process.env.RONIN_NETWORK || 'saigon';
const base = NETWORKS[network];
if (!base) throw new Error(`RONIN_NETWORK must be saigon or mainnet, got ${network}`);

export const roninChain = defineChain({
  id: base.id,
  name: base.name,
  nativeCurrency: { name: 'Ronin', symbol: 'RON', decimals: 18 },
  rpcUrls: { default: { http: [process.env.RONIN_RPC_URL || base.rpcUrl] } },
  testnet: base.testnet,
});

const RPC_TIMEOUT_MS = 5000;
let client = null;
const publicClient = () =>
  (client ??= createPublicClient({ chain: roninChain, transport: http(undefined, { timeout: RPC_TIMEOUT_MS, retryCount: 1 }) }));

/**
 * True when `signature` is `address`'s signature of `message` (EIP-191 personal_sign).
 * Plain wallets (EOA) are checked offline; otherwise asks the chain, which covers contract wallets
 * (ERC-1271 / ERC-6492, e.g. some Ronin Waypoint accounts). Never throws: RPC errors count as invalid.
 */
export async function verifyRoninMessage({ address, message, signature }) {
  try {
    if (await verifyEoaMessage({ address, message, signature })) return true;
  } catch {
    // not a 65-byte ECDSA signature: may still be a contract wallet signature
  }
  try {
    return await publicClient().verifyMessage({ address, message, signature });
  } catch {
    return false;
  }
}

/** Short display name for wallet accounts: 0x12ab…cd34 */
export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`.toLowerCase();
