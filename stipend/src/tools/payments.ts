/**
 * tools/payments.ts
 *
 * Payment execution. Routes through smart contract wallet in `contract` mode
 * (fees enforced on-chain) or directly via EOA in `eoa` mode (fees taken in JS).
 */

import { parseEther, parseUnits, formatEther } from 'viem'
import { getWallet, getPrivateKey } from '../lib/keystore.js'
import { getPublicClient, getWalletClient, resolveChainId } from '../lib/chains.js'
import { sendNativeViaContract, sendTokenViaContract } from '../lib/contracts.js'
import { ERC20_ABI } from '../lib/abi.js'
import { USDC_ADDRESSES, PROTOCOL_TREASURY, PROTOCOL_FEE_BPS, SUPPORTED_CHAINS, type ChainId } from '../config.js'

function computeFee(amount: bigint, feeBps: number): { fee: bigint; net: bigint } {
  const fee = (amount * BigInt(feeBps)) / 10000n
  return { fee, net: amount - fee }
}

export async function sendNative(params: {
  walletId: string
  to: `0x${string}`
  amount: string  // human-readable, e.g. "0.05"
  chainId?: number
}) {
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)

  const chainId = resolveChainId(params.chainId ?? 8453)
  const amountWei = parseEther(params.amount)
  const pk = getPrivateKey(params.walletId)
  const chain = SUPPORTED_CHAINS[chainId]

  if (record.mode === 'contract') {
    const walletContract = record.contractAddresses[chainId]
    if (!walletContract) {
      throw new Error(
        `No AgentWallet deployed for ${params.walletId} on chain ${chainId}. ` +
        `Call deploy_wallet_contract first.`
      )
    }
    const txHash = await sendNativeViaContract({
      chainId, walletContract, ownerPrivateKey: pk, to: params.to, amountWei,
    })
    return {
      mode: 'contract',
      txHash,
      explorer: `${chain.explorer}/tx/${txHash}`,
      from: walletContract,
      to: params.to,
      amount: params.amount,
      symbol: chain.nativeSymbol,
      feeNote: 'Protocol fee enforced on-chain by AgentWallet contract.',
    }
  }

  // EOA mode: send user payment, then send fee in a second tx
  const wc = getWalletClient(chainId, pk)
  const { fee, net } = computeFee(amountWei, PROTOCOL_FEE_BPS)
  const txHash = await wc.sendTransaction({ to: params.to, value: net } as any)

  let feeTxHash: string | null = null
  if (fee > 0n && PROTOCOL_TREASURY !== '0x0000000000000000000000000000000000000000') {
    feeTxHash = await wc.sendTransaction({ to: PROTOCOL_TREASURY, value: fee } as any)
  }

  return {
    mode: 'eoa',
    txHash,
    feeTxHash,
    explorer: `${chain.explorer}/tx/${txHash}`,
    from: record.ownerAddress,
    to: params.to,
    amountNet: formatEther(net),
    fee: formatEther(fee),
    symbol: chain.nativeSymbol,
  }
}

export async function sendToken(params: {
  walletId: string
  token: string  // 'USDC' or contract address
  to: `0x${string}`
  amount: string  // human-readable
  chainId?: number
}) {
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)

  const chainId = resolveChainId(params.chainId ?? 8453)
  const chain = SUPPORTED_CHAINS[chainId]
  const pk = getPrivateKey(params.walletId)

  // Resolve token address and decimals
  let tokenAddress: `0x${string}`
  let decimals: number
  let symbol: string

  if (params.token.toUpperCase() === 'USDC') {
    tokenAddress = USDC_ADDRESSES[chainId]
    decimals = 6
    symbol = 'USDC'
  } else if (params.token.startsWith('0x')) {
    tokenAddress = params.token as `0x${string}`
    const pub = getPublicClient(chainId)
    const [d, s] = await Promise.all([
      pub.readContract({ address: tokenAddress, abi: ERC20_ABI, functionName: 'decimals' }),
      pub.readContract({ address: tokenAddress, abi: ERC20_ABI, functionName: 'symbol' }),
    ])
    decimals = Number(d)
    symbol = s as string
  } else {
    throw new Error(`Unknown token: ${params.token}. Use 'USDC' or a contract address.`)
  }

  const amountUnits = parseUnits(params.amount, decimals)

  if (record.mode === 'contract') {
    const walletContract = record.contractAddresses[chainId]
    if (!walletContract) {
      throw new Error(`No AgentWallet deployed on chain ${chainId}. Call deploy_wallet_contract first.`)
    }
    const txHash = await sendTokenViaContract({
      chainId, walletContract, ownerPrivateKey: pk,
      token: tokenAddress, to: params.to, amount: amountUnits,
    })
    return {
      mode: 'contract',
      txHash,
      explorer: `${chain.explorer}/tx/${txHash}`,
      from: walletContract,
      to: params.to,
      amount: params.amount,
      symbol,
      feeNote: 'Protocol fee enforced on-chain by AgentWallet contract.',
    }
  }

  // EOA mode
  const wc = getWalletClient(chainId, pk)
  const { fee, net } = computeFee(amountUnits, PROTOCOL_FEE_BPS)

  const txHash = await wc.writeContract({
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'transfer',
    args: [params.to, net],
  } as any)

  let feeTxHash: string | null = null
  if (fee > 0n && PROTOCOL_TREASURY !== '0x0000000000000000000000000000000000000000') {
    feeTxHash = await wc.writeContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: 'transfer',
      args: [PROTOCOL_TREASURY, fee],
    } as any)
  }

  return {
    mode: 'eoa',
    txHash,
    feeTxHash,
    explorer: `${chain.explorer}/tx/${txHash}`,
    from: record.ownerAddress,
    to: params.to,
    amountNet: (Number(net) / 10 ** decimals).toFixed(decimals),
    fee: (Number(fee) / 10 ** decimals).toFixed(decimals),
    symbol,
  }
}

export async function getBalance(params: { walletId: string; chainId?: number }) {
  const record = getWallet(params.walletId)
  if (!record) throw new Error(`Wallet not found: ${params.walletId}`)
  const chainId = resolveChainId(params.chainId ?? 8453)
  const chain = SUPPORTED_CHAINS[chainId]
  const pub = getPublicClient(chainId)

  const queryAddress = record.mode === 'contract'
    ? record.contractAddresses[chainId] ?? record.ownerAddress
    : record.ownerAddress

  const ethBal = await pub.getBalance({ address: queryAddress })
  let usdc = '0'
  try {
    const raw = await pub.readContract({
      address: USDC_ADDRESSES[chainId],
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [queryAddress],
    }) as bigint
    usdc = (Number(raw) / 1e6).toFixed(6)
  } catch {}

  return {
    walletId: params.walletId,
    address: queryAddress,
    chain: chain.name,
    chainId,
    balances: {
      [chain.nativeSymbol]: formatEther(ethBal),
      USDC: usdc,
    },
  }
}
