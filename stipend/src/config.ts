/**
 * config.ts
 *
 * Single source of truth for chain configuration, token addresses,
 * factory deployments, and protocol fee parameters.
 */

import { mainnet, base, arbitrum, optimism, polygon, type Chain } from 'viem/chains'

export type ChainId = 1 | 8453 | 42161 | 10 | 137

export interface ChainConfig {
  name: string
  chain: Chain
  nativeSymbol: string
  explorer: string
}

export const SUPPORTED_CHAINS: Record<ChainId, ChainConfig> = {
  1:     { name: 'Ethereum', chain: mainnet, nativeSymbol: 'ETH',   explorer: 'https://etherscan.io' },
  8453:  { name: 'Base',     chain: base,    nativeSymbol: 'ETH',   explorer: 'https://basescan.org' },
  42161: { name: 'Arbitrum', chain: arbitrum,nativeSymbol: 'ETH',   explorer: 'https://arbiscan.io' },
  10:    { name: 'Optimism', chain: optimism,nativeSymbol: 'ETH',   explorer: 'https://optimistic.etherscan.io' },
  137:   { name: 'Polygon',  chain: polygon, nativeSymbol: 'MATIC', explorer: 'https://polygonscan.com' },
}

/**
 * RPC URLs. Override per-chain via env.
 * Public RPCs are fine for development; production use should set custom RPCs.
 */
export const RPC_URLS: Record<ChainId, string> = {
  1:     process.env.ETH_RPC_URL     || 'https://eth.llamarpc.com',
  8453:  process.env.BASE_RPC_URL    || 'https://mainnet.base.org',
  42161: process.env.ARB_RPC_URL     || 'https://arb1.arbitrum.io/rpc',
  10:    process.env.OP_RPC_URL      || 'https://mainnet.optimism.io',
  137:   process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
}

/**
 * Canonical USDC addresses (native, not bridged).
 */
export const USDC_ADDRESSES: Record<ChainId, `0x${string}`> = {
  1:     '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  8453:  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  42161: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  10:    '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
  137:   '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
}

/**
 * Stipend factory addresses per chain.
 *
 * IMPORTANT: These are placeholders. Deploy `AgentWalletFactory` from
 * `contracts/` to each chain you want to support, then paste the addresses
 * here. The factory address determines the canonical protocol — anyone
 * using these addresses is using the canonical Stipend protocol with the
 * canonical fee receiver.
 *
 * To deploy:
 *   cd contracts
 *   PROTOCOL_TREASURY=0xYourTreasury PROTOCOL_FEE_BPS=30 \
 *     forge script script/Deploy.s.sol --rpc-url $BASE_RPC_URL \
 *     --private-key $DEPLOYER_PK --broadcast --verify
 */
export const FACTORY_ADDRESSES: Partial<Record<ChainId, `0x${string}`>> = {
  // 1:     '0x0000000000000000000000000000000000000000',
  // 8453:  '0x0000000000000000000000000000000000000000',
  // 42161: '0x0000000000000000000000000000000000000000',
  // 10:    '0x0000000000000000000000000000000000000000',
  // 137:   '0x0000000000000000000000000000000000000000',
}

/**
 * Wallet mode.
 *
 * - `contract`: Wallets are AgentWallet smart contracts deployed via the canonical
 *               factory. Fees are enforced on-chain and cannot be bypassed by
 *               forking this client. Requires factory addresses to be set above.
 *
 * - `eoa`:      Wallets are standard EOAs. Fees are taken in JS by sending a
 *               separate transfer to the treasury after each user transfer.
 *               Forks of this client can remove the JS fee logic. Use this mode
 *               for development or when contract-mode infrastructure is unavailable.
 */
export type WalletMode = 'contract' | 'eoa'
export const WALLET_MODE: WalletMode = (process.env.STIPEND_MODE as WalletMode) || 'contract'

/**
 * Protocol fee parameters. Used in `eoa` mode only — in `contract` mode the
 * factory's hardcoded values are authoritative.
 */
export const PROTOCOL_TREASURY: `0x${string}` =
  (process.env.PROTOCOL_TREASURY as `0x${string}`) || '0x0000000000000000000000000000000000000000'

export const PROTOCOL_FEE_BPS: number = parseInt(process.env.PROTOCOL_FEE_BPS || '30')

/**
 * Local keystore path. Stores AES-256-GCM encrypted private keys.
 */
export const KEYSTORE_PATH: string =
  process.env.STIPEND_KEYSTORE || `${process.env.HOME}/.stipend/keystore.json`

export const ENCRYPTION_SECRET: string = process.env.STIPEND_SECRET || ''
