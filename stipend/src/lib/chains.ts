/**
 * chains.ts — viem public/wallet client factory.
 */

import { createPublicClient, createWalletClient, http, type PublicClient } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { SUPPORTED_CHAINS, RPC_URLS, type ChainId } from '../config.js'

const publicClientCache = new Map<ChainId, PublicClient>()

export function getPublicClient(chainId: ChainId): PublicClient {
  if (publicClientCache.has(chainId)) return publicClientCache.get(chainId)!
  const { chain } = SUPPORTED_CHAINS[chainId]
  const client = createPublicClient({ chain, transport: http(RPC_URLS[chainId]) }) as PublicClient
  publicClientCache.set(chainId, client)
  return client
}

export function getWalletClient(chainId: ChainId, privateKey: `0x${string}`) {
  const { chain } = SUPPORTED_CHAINS[chainId]
  const account = privateKeyToAccount(privateKey)
  return createWalletClient({ account, chain, transport: http(RPC_URLS[chainId]) })
}

export function resolveChainId(input: string | number): ChainId {
  const id = typeof input === 'string' ? parseInt(input) : input
  if (!(id in SUPPORTED_CHAINS)) {
    const supported = Object.entries(SUPPORTED_CHAINS)
      .map(([k, v]) => `${v.name} (${k})`).join(', ')
    throw new Error(`Unsupported chain ID: ${id}. Supported: ${supported}`)
  }
  return id as ChainId
}

export function getSupportedChainsInfo() {
  return Object.entries(SUPPORTED_CHAINS).map(([id, info]) => ({
    chainId: parseInt(id),
    name: info.name,
    nativeSymbol: info.nativeSymbol,
    explorer: info.explorer,
  }))
}
