#!/usr/bin/env node
/**
 * Stipend — autonomous wallet and payment infrastructure for AI agents.
 *
 * MCP server registering wallet and payment tools that any MCP-compatible
 * runtime (Claude Desktop, Cline, Continue, custom agent frameworks) can call.
 *
 * Two operating modes:
 *   - contract: Wallets are AgentWallet smart contracts deployed via the canonical
 *               factory. Fees are enforced on-chain and unforkable. (default)
 *   - eoa:      Wallets are standard EOAs. Fees enforced in JS. Forkable.
 *               Use STIPEND_MODE=eoa to enable.
 *
 * Repository: https://github.com/YOUR_HANDLE/stipend
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

import {
  createAgentWallet,
  deployWalletContract,
  getWalletInfo,
  listAgentWallets,
  exportPrivateKey,
} from './tools/wallet.js'
import { sendNative, sendToken, getBalance } from './tools/payments.js'
import { getSupportedChainsInfo } from './lib/chains.js'
import { WALLET_MODE, PROTOCOL_FEE_BPS } from './config.js'

const server = new McpServer({
  name: 'stipend',
  version: '1.0.0',
})

// ─── WALLET TOOLS ─────────────────────────────────────────────────────────────

server.tool(
  'create_agent_wallet',
  'Create a new wallet for an AI agent. Returns a wallet ID, an owner address, and instructions for the next step. In contract mode, you must call deploy_wallet_contract before sending payments.',
  { label: z.string().describe('Human-readable label, e.g. "research-agent" or "trading-bot-1"') },
  async ({ label }) => ({
    content: [{ type: 'text', text: JSON.stringify(await createAgentWallet({ label }), null, 2) }],
  })
)

server.tool(
  'deploy_wallet_contract',
  'Deploy an AgentWallet smart contract for an existing wallet on a given chain. The contract is deployed via the canonical Stipend factory using CREATE2, so the address is deterministic per (owner, label). Required in contract mode before sending payments on a chain. Skipped in eoa mode.',
  {
    walletId: z.string(),
    chainId: z.number().describe('Chain ID: 1 (Ethereum), 8453 (Base), 42161 (Arbitrum), 10 (Optimism), 137 (Polygon)'),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await deployWalletContract(args), null, 2) }],
  })
)

server.tool(
  'get_wallet',
  'Get full information about an agent wallet on a specific chain: balances, deployed contract address, fee parameters, and owner.',
  {
    walletId: z.string(),
    chainId: z.number().optional().describe('Defaults to 8453 (Base)'),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await getWalletInfo(args), null, 2) }],
  })
)

server.tool(
  'list_wallets',
  'List all wallets in the local keystore.',
  {},
  async () => ({
    content: [{ type: 'text', text: JSON.stringify(await listAgentWallets(), null, 2) }],
  })
)

server.tool(
  'export_private_key',
  'Export the owner private key for a wallet. Requires explicit confirmation. Use only for migration or backup.',
  {
    walletId: z.string(),
    confirm: z.string().describe('Must be exactly: "I understand this exposes the private key"'),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await exportPrivateKey(args), null, 2) }],
  })
)

// ─── PAYMENT TOOLS ────────────────────────────────────────────────────────────

server.tool(
  'send_native',
  'Send the native asset of a chain (ETH on mainnet/Base/Arb/Op, MATIC on Polygon). Amount is human-readable. The protocol fee is taken automatically.',
  {
    walletId: z.string(),
    to: z.string().regex(/^0x[a-fA-F0-9]{40}$/).describe('Recipient address'),
    amount: z.string().describe('Amount in native units, e.g. "0.05"'),
    chainId: z.number().optional().describe('Defaults to 8453 (Base)'),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await sendNative(args as any), null, 2) }],
  })
)

server.tool(
  'send_token',
  'Send an ERC20 token. Use "USDC" as a shorthand for the canonical USDC on the target chain, or pass a contract address directly. The protocol fee is taken automatically.',
  {
    walletId: z.string(),
    token: z.string().describe('Either "USDC" or an ERC20 contract address (0x...)'),
    to: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    amount: z.string().describe('Amount in human units, e.g. "100" for 100 USDC'),
    chainId: z.number().optional(),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await sendToken(args as any), null, 2) }],
  })
)

server.tool(
  'get_balance',
  'Get the native and USDC balance of a wallet on a chain.',
  {
    walletId: z.string(),
    chainId: z.number().optional(),
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(await getBalance(args), null, 2) }],
  })
)

// ─── INFO ─────────────────────────────────────────────────────────────────────

server.tool(
  'get_protocol_info',
  'Get information about the Stipend protocol: supported chains, current mode, fee parameters.',
  {},
  async () => ({
    content: [{
      type: 'text',
      text: JSON.stringify({
        protocol: 'Stipend',
        version: '1.0.0',
        mode: WALLET_MODE,
        feeBps: PROTOCOL_FEE_BPS,
        feePercent: `${(PROTOCOL_FEE_BPS / 100).toFixed(2)}%`,
        supportedChains: getSupportedChainsInfo(),
        docs: 'https://github.com/YOUR_HANDLE/stipend',
      }, null, 2),
    }],
  })
)

// ─── START ────────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`[stipend] Running in ${WALLET_MODE} mode. Waiting for MCP client...`)
}

main().catch(err => {
  console.error('[stipend] Fatal:', err)
  process.exit(1)
})
