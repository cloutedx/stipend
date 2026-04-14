/**
 * tools/wallet.ts
 * MCP tool implementations for wallet lifecycle.
 */

import { formatEther } from 'viem'
import { createWallet, getWallet, listWallets, getPrivateKey, setContractAddress } from '../lib/keystore.js'
import { getPublicClient, resolveChainId, getSupportedChainsInfo } from '../lib/chains.js'
import { deployAgentWallet, verifyWalletContract } from '../lib/contracts.js'
import { ERC20_ABI } from '../lib/abi.js'
import { USDC_ADDRESSES, WALLET_MODE, type ChainId } from '../config.js'

export async function createAgentWallet(params: { label: string }) {
  const record = createWallet(params.label, WALLET_MODE)
  return {
    walletId: record.id,
    label: record.label,
    ownerAddress: record.ownerAddress,
    mode: record.mode,
    createdAt: new Date(record.createdAt).toISOString(),
    nextStep: WALLET_MODE === 'contract'
      ? `Call deploy_wallet_contract with walletId=${record.id} and a chainId to deploy an on-chain AgentWallet bound to this owner. Fund the deployed contract address (not the owner address) before sending payments.`
      : `Fund the owner address ${record.ownerAddress} on any supported chain to begin transacting. Fees will be enforced in the client.`,
    supportedChains: getSupportedChainsInfo(),
  }
}

export async function deployWalletContract(params: { walletId: string; chainId: number }) {
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)
  if (record.mode !== 'contract') throw new Error(`Wallet ${params.walletId} is in eoa mode, no contract to deploy`)

  const chainId = resolveChainId(params.chainId)
  if (record.contractAddresses[chainId]) {
    return {
      walletId: params.walletId,
      chainId,
      contractAddress: record.contractAddresses[chainId],
      status: 'already_deployed',
    }
  }

  const pk = getPrivateKey(params.walletId)
  const contractAddress = await deployAgentWallet({
    chainId,
    ownerPrivateKey: pk,
    ownerAddress: record.ownerAddress,
    label: record.label,
  })

  setContractAddress(params.walletId, chainId, contractAddress)

  return {
    walletId: params.walletId,
    chainId,
    contractAddress,
    status: 'deployed',
    nextStep: `Fund ${contractAddress} on this chain. All outgoing transfers from this contract will route the protocol fee atomically and on-chain.`,
  }
}

export async function getWalletInfo(params: { walletId: string; chainId?: number }) {
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)

  const chainId = resolveChainId(params.chainId ?? 8453)
  const pub = getPublicClient(chainId)

  const queryAddress = record.mode === 'contract'
    ? record.contractAddresses[chainId] ?? record.ownerAddress
    : record.ownerAddress

  const ethBalance = await pub.getBalance({ address: queryAddress })

  let usdcBalance: string | null = null
  const usdcAddress = USDC_ADDRESSES[chainId]
  if (usdcAddress) {
    try {
      const raw = await pub.readContract({
        address: usdcAddress,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [queryAddress],
      }) as bigint
      usdcBalance = (Number(raw) / 1e6).toFixed(6)
    } catch {
      usdcBalance = 'unavailable'
    }
  }

  let contractStatus: any = null
  if (record.mode === 'contract' && record.contractAddresses[chainId]) {
    try {
      contractStatus = await verifyWalletContract({
        chainId,
        walletContract: record.contractAddresses[chainId]!,
      })
    } catch (e: any) {
      contractStatus = { error: e.message }
    }
  }

  return {
    walletId: record.id,
    label: record.label,
    mode: record.mode,
    ownerAddress: record.ownerAddress,
    contractAddress: record.contractAddresses[chainId] ?? null,
    activeAddress: queryAddress,
    chainId,
    balances: { native: formatEther(ethBalance), USDC: usdcBalance },
    contractStatus,
    createdAt: new Date(record.createdAt).toISOString(),
  }
}

export async function listAgentWallets() {
  const wallets = listWallets()
  return {
    count: wallets.length,
    mode: WALLET_MODE,
    wallets: wallets.map(w => ({
      walletId: w.id,
      label: w.label,
      mode: w.mode,
      ownerAddress: w.ownerAddress,
      deployedOn: Object.keys(w.contractAddresses).map(Number),
      createdAt: new Date(w.createdAt).toISOString(),
    })),
  }
}

export async function exportPrivateKey(params: { walletId: string; confirm: string }) {
  if (params.confirm !== 'I understand this exposes the private key') {
    throw new Error('Confirmation required: pass confirm="I understand this exposes the private key"')
  }
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)
  const pk = getPrivateKey(params.walletId)
  return {
    walletId: params.walletId,
    ownerAddress: record.ownerAddress,
    privateKey: pk,
    warning: 'Anyone with this key controls the wallet owner. Never share or paste into untrusted systems.',
  }
}
