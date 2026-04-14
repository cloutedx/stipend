/**
 * contracts.ts
 *
 * Functions for interacting with deployed AgentWallet and AgentWalletFactory
 * contracts. Used in `contract` mode where fees are enforced on-chain.
 */

import { encodeFunctionData, keccak256, toBytes, parseEther, parseUnits } from 'viem'
import { AGENT_WALLET_ABI, FACTORY_ABI, ERC20_ABI } from './abi.js'
import { getPublicClient, getWalletClient } from './chains.js'
import { FACTORY_ADDRESSES, type ChainId } from '../config.js'

export function getFactoryAddress(chainId: ChainId): `0x${string}` {
  const addr = FACTORY_ADDRESSES[chainId]
  if (!addr) {
    throw new Error(
      `No Stipend factory deployed on chain ${chainId}. ` +
      `Deploy AgentWalletFactory from contracts/ and add the address to src/config.ts.`
    )
  }
  return addr
}

/**
 * Deploy a new AgentWallet for the given owner via the canonical factory.
 * Returns the deployed wallet contract address.
 */
export async function deployAgentWallet(params: {
  chainId: ChainId
  ownerPrivateKey: `0x${string}`
  ownerAddress: `0x${string}`
  label: string
}): Promise<`0x${string}`> {
  const { chainId, ownerPrivateKey, ownerAddress, label } = params
  const factory = getFactoryAddress(chainId)
  const wallet = getWalletClient(chainId, ownerPrivateKey)
  const pub = getPublicClient(chainId)

  const salt = keccak256(toBytes(label))

  // Predict address first for logging
  const predicted = await pub.readContract({
    address: factory,
    abi: FACTORY_ABI,
    functionName: 'predictAddress',
    args: [ownerAddress, salt],
  }) as `0x${string}`

  const hash = await wallet.writeContract({
    address: factory,
    abi: FACTORY_ABI,
    functionName: 'createWallet',
    args: [ownerAddress, salt],
  } as any)

  await pub.waitForTransactionReceipt({ hash })
  return predicted
}

/**
 * Send native asset via AgentWallet contract. Fee enforced on-chain.
 */
export async function sendNativeViaContract(params: {
  chainId: ChainId
  walletContract: `0x${string}`
  ownerPrivateKey: `0x${string}`
  to: `0x${string}`
  amountWei: bigint
}): Promise<`0x${string}`> {
  const { chainId, walletContract, ownerPrivateKey, to, amountWei } = params
  const wallet = getWalletClient(chainId, ownerPrivateKey)
  return await wallet.writeContract({
    address: walletContract,
    abi: AGENT_WALLET_ABI,
    functionName: 'sendNative',
    args: [to, amountWei],
  } as any)
}

/**
 * Send ERC20 token via AgentWallet contract. Fee enforced on-chain.
 */
export async function sendTokenViaContract(params: {
  chainId: ChainId
  walletContract: `0x${string}`
  ownerPrivateKey: `0x${string}`
  token: `0x${string}`
  to: `0x${string}`
  amount: bigint
}): Promise<`0x${string}`> {
  const { chainId, walletContract, ownerPrivateKey, token, to, amount } = params
  const wallet = getWalletClient(chainId, ownerPrivateKey)
  return await wallet.writeContract({
    address: walletContract,
    abi: AGENT_WALLET_ABI,
    functionName: 'sendToken',
    args: [token, to, amount],
  } as any)
}

/**
 * Generic contract call via AgentWallet (for DeFi interactions).
 */
export async function executeViaContract(params: {
  chainId: ChainId
  walletContract: `0x${string}`
  ownerPrivateKey: `0x${string}`
  to: `0x${string}`
  value: bigint
  data: `0x${string}`
}): Promise<`0x${string}`> {
  const { chainId, walletContract, ownerPrivateKey, to, value, data } = params
  const wallet = getWalletClient(chainId, ownerPrivateKey)
  return await wallet.writeContract({
    address: walletContract,
    abi: AGENT_WALLET_ABI,
    functionName: 'execute',
    args: [to, value, data],
  } as any)
}

/**
 * Verify that a wallet contract is enforcing the canonical fee parameters.
 * Useful for agents that want to confirm they're using a real Stipend wallet.
 */
export async function verifyWalletContract(params: {
  chainId: ChainId
  walletContract: `0x${string}`
}): Promise<{ treasury: `0x${string}`; feeBps: number; owner: `0x${string}` }> {
  const { chainId, walletContract } = params
  const pub = getPublicClient(chainId)
  const [treasury, feeBps, owner] = await Promise.all([
    pub.readContract({ address: walletContract, abi: AGENT_WALLET_ABI, functionName: 'PROTOCOL_TREASURY' }),
    pub.readContract({ address: walletContract, abi: AGENT_WALLET_ABI, functionName: 'PROTOCOL_FEE_BPS' }),
    pub.readContract({ address: walletContract, abi: AGENT_WALLET_ABI, functionName: 'owner' }),
  ])
  return {
    treasury: treasury as `0x${string}`,
    feeBps: Number(feeBps),
    owner: owner as `0x${string}`,
  }
}
