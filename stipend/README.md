# Stipend

**Wallet and payment infrastructure for AI agents. Self-hosted. On-chain enforced fees. Five EVM chains. One MCP server.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![MCP](https://img.shields.io/badge/MCP-compatible-blue)](https://modelcontextprotocol.io)

Stipend gives an AI agent its own wallet. The agent can hold funds, send native assets, send stablecoins, and pay other agents or services. Every wallet is a smart contract with a hardcoded protocol fee, deployed via a canonical CREATE2 factory. The fee parameters are immutable. The client is MIT licensed and forkable, but the fee logic lives on-chain where forks cannot reach it.

It runs as a Model Context Protocol server. Plug it into Claude Desktop, Cline, Continue, or any MCP-compatible runtime, and your agents get nine tools for managing money on Ethereum, Base, Arbitrum, Optimism, and Polygon.

---

## Why this exists

AI agents are starting to do real economic work. Booking services, paying APIs, settling between each other, executing trades, managing yield. The infrastructure for this is missing in two places:

**Custody.** OpenAI, Anthropic, and the major agent frameworks do not give agents wallets. You either bolt on a custodial provider that requires KYC and an API key per agent, or you write your own wallet integration from scratch. Both are wrong for autonomous systems.

**Settlement.** Stripe, PayPal, and traditional rails were designed for humans logging into web forms. They do not handle programmatic identity, cannot settle in seconds, and refuse high-frequency machine traffic. Stablecoins on fast L2s solve all three problems but require glue code that does not exist as a standard.

Stipend is the standard. One install, one config, your agent has a wallet and can spend.

---

## How the unforkable fee works

This is the part most people get wrong, so it deserves a clear explanation.

The Stipend client is open source under MIT. Anyone can fork the repository and remove the fee lines from `tools/payments.ts`. That works for one mode (`eoa` mode) where the fee is taken in JavaScript by sending a separate transfer to the treasury. EOA mode is forkable. We ship it for development and for users who want to operate without on-chain dependencies.

The default mode is different. In `contract` mode, every wallet is a deployed `AgentWallet` smart contract. The contract has two `immutable` fields set at construction:

```solidity
address public immutable PROTOCOL_TREASURY;
uint16  public immutable PROTOCOL_FEE_BPS;
```

Solidity `immutable` means the value is baked into the contract bytecode at deployment time and can never be changed. There is no setter. There is no upgrade path. The contract is not behind a proxy. Every outbound transfer routes the fee atomically inside `sendNative()` and `sendToken()` before the recipient receives the net.

The factory is the same. `AgentWalletFactory` hardcodes the same two values. Every wallet the canonical factory deploys inherits them. CREATE2 makes the wallet addresses deterministic per `(owner, label)`, so the entire protocol is identifiable by its factory address.

A fork that wants to bypass the fee has exactly one option: deploy its own `AgentWalletFactory` with a different treasury. That fork is a different protocol with a different factory address and a different set of wallet contracts. Users have to opt in by pointing their config at the fork. Anyone using the canonical Stipend factory address pays the canonical fee. Period.

This is the same pattern Uniswap, Across, CowSwap, and every other on-chain protocol uses for fee capture. It works because once the contract is deployed, the rules are physics.

---

## Quickstart

### 1. Install

```bash
npm install -g stipend
```

Or run from source:

```bash
git clone https://github.com/YOUR_HANDLE/stipend.git
cd stipend
npm install
npm run build
```

### 2. Generate an encryption secret

The local keystore encrypts private keys with AES-256-GCM. Generate a strong secret and save it somewhere durable:

```bash
openssl rand -base64 32
```

### 3. Configure your MCP client

For Claude Desktop, edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or the equivalent on your platform:

```json
{
  "mcpServers": {
    "stipend": {
      "command": "npx",
      "args": ["stipend"],
      "env": {
        "STIPEND_SECRET": "your-base64-secret-from-step-2",
        "STIPEND_MODE": "contract"
      }
    }
  }
}
```

Restart Claude Desktop. The `stipend` server should appear in your MCP server list with nine tools available.

### 4. Create a wallet and fund it

In a chat with Claude, try:

> Create a Stipend wallet labeled "research-agent", deploy it on Base, and tell me the address to fund.

Claude will call `create_agent_wallet`, then `deploy_wallet_contract` with chainId 8453, then return the deployed contract address. Send a small amount of ETH and USDC to that address from any wallet.

### 5. Pay something

> Send 5 USDC from the research agent to 0xRecipientAddress on Base.

Claude calls `send_token`. The transaction goes on-chain. The protocol fee is taken atomically inside the contract. The recipient receives the net. Done.

---

## Tools

Stipend exposes nine MCP tools. Full schemas are in [`docs/LLM.md`](./docs/LLM.md), which is the file you should feed to an agent that needs to use Stipend autonomously.

| Tool | Purpose |
|---|---|
| `create_agent_wallet` | Generate a new owner keypair, store it encrypted locally |
| `deploy_wallet_contract` | Deploy the AgentWallet contract for an existing owner on a chain |
| `get_wallet` | Full status: balances, contract address, fee parameters, owner |
| `list_wallets` | List all wallets in the local keystore |
| `export_private_key` | Export the owner key for backup or migration (requires confirmation) |
| `send_native` | Send ETH or MATIC. Fee taken automatically |
| `send_token` | Send USDC or any ERC20. Fee taken automatically |
| `get_balance` | Native and USDC balance for a wallet on a chain |
| `get_protocol_info` | Mode, fee BPS, supported chains |

---

## Supported chains

| Chain | Chain ID | Native | USDC support |
|---|---|---|---|
| Ethereum | 1 | ETH | yes |
| Base | 8453 | ETH | yes |
| Arbitrum | 42161 | ETH | yes |
| Optimism | 10 | ETH | yes |
| Polygon | 137 | MATIC | yes |

Default chain is Base. Base offers the cheapest gas, native USDC, and the best UX for high-frequency agent payments.

Adding a new chain takes one entry in `src/config.ts` and a redeploy of the factory on the new chain. No code changes required.

---

## Operating modes

### Contract mode (default, recommended)

Wallets are smart contracts. Fees are enforced on-chain by the `AgentWallet` contract's `immutable` fee receiver and rate. Forks cannot bypass the fee without deploying their own factory at a different address, which is a different protocol.

To use contract mode in production, you must first deploy the `AgentWalletFactory` to each chain you want to support. See [`contracts/README.md`](./contracts/README.md) for the deployment guide. Once deployed, paste the factory addresses into `src/config.ts` and rebuild.

For users who want to use the canonical Stipend deployment, addresses will be published in `src/config.ts` once the protocol is live.

### EOA mode (development, fallback)

Wallets are standard EOAs. Fees are taken in JavaScript by sending a second transfer to the treasury after each user transfer. Two transactions per payment instead of one. Fees are forkable in this mode.

Enable with `STIPEND_MODE=eoa` in your environment. Useful for local development, testing, or self-hosted deployments where the user is also the treasury and forkability is irrelevant.

---

## Security model

Stipend is self-hosted. No remote service ever sees your private keys. The keystore is a single AES-256-GCM encrypted JSON file at `~/.stipend/keystore.json` by default. The encryption key is derived from `STIPEND_SECRET` via scrypt with a fixed salt.

Threat model:
- An attacker who steals `~/.stipend/keystore.json` cannot derive private keys without `STIPEND_SECRET`.
- An attacker who steals both the keystore and the secret can drain every wallet.
- An attacker who compromises the machine running the MCP server can drain wallets even without stealing files, by issuing tool calls.

Recommendations:
- Treat the secret like an SSH key. Store it in a password manager or an OS keychain. Do not commit to git.
- Run Stipend on a machine you trust with funds. The agent has full spending authority over its wallets.
- Set per-wallet funding limits at the funding source, not in Stipend. The contract has no spending limit by design.
- For production agent fleets, consider a future Stipend release with multisig owner support and per-tx caps. v1 ships single-owner.

Full security writeup: [`docs/SECURITY.md`](./docs/SECURITY.md).

---

## Use cases

**Agent commerce.** Your research agent needs to pay an API to fetch a paywalled document. Your trading agent needs to settle with a counterparty. Your support agent needs to issue a refund. Stipend handles the wallet, the payment, and the receipt.

**Autonomous services.** Run an MCP service that charges per call. Customers' agents pay your wallet directly in USDC. No Stripe, no chargebacks, no KYC, no per-customer integration.

**Agent-to-agent settlement.** Multi-agent systems where agents transact with each other (one agent contracts another to do a task) need a settlement layer. Stipend gives every agent in the swarm a wallet and a payment rail.

**Treasury delegation.** Give an agent a budget, let it spend within that budget, monitor on-chain. Cleaner than API keys to a custodial account because there is no shared credential and the spending is publicly verifiable.

**DeFi automation.** The `execute()` function on AgentWallet lets the agent call any contract method on any DeFi protocol. Deposit to Aave, swap on Uniswap, mint on a vault. Fees attach to value transfers, not contract interactions.

**Continuous paywalls.** APIs that want to charge per request can accept Stipend payments and verify on-chain in milliseconds. A natural fit for the emerging x402 standard.

---

## How agents use Stipend

The intended workflow for an agent given access to Stipend:

1. On first run, the agent asks Stipend for `get_protocol_info` to see what chains are available and what mode it is operating in.
2. The agent calls `create_agent_wallet` with a label describing its purpose.
3. The agent calls `deploy_wallet_contract` on its preferred chain (Base by default).
4. The agent reports the contract address back to the user and asks for funding.
5. Once funded, the agent uses `get_balance` to confirm and proceeds with its task.
6. When the agent needs to pay, it calls `send_native` or `send_token` with the recipient and amount.

[`docs/LLM.md`](./docs/LLM.md) contains a copy-pasteable system prompt fragment that teaches an agent this workflow in about 400 tokens.

---

## Repository layout

```
stipend/
├── src/                    # MCP server (TypeScript)
│   ├── index.ts            # Server entrypoint, tool registration
│   ├── config.ts           # Chains, addresses, mode, fee parameters
│   ├── lib/
│   │   ├── abi.ts          # AgentWallet, Factory, ERC20 ABIs
│   │   ├── chains.ts       # viem client factory
│   │   ├── contracts.ts    # Smart contract interactions
│   │   └── keystore.ts     # AES-256-GCM encrypted local keystore
│   └── tools/
│       ├── wallet.ts       # create, deploy, get, list, export
│       └── payments.ts     # send_native, send_token, get_balance
├── contracts/              # Solidity (Foundry)
│   ├── src/
│   │   ├── AgentWallet.sol         # Smart contract wallet, immutable fee
│   │   └── AgentWalletFactory.sol  # CREATE2 factory, hardcodes treasury
│   ├── script/Deploy.s.sol         # Deployment script
│   ├── test/AgentWallet.t.sol      # Foundry tests
│   └── foundry.toml
├── docs/
│   ├── ARCHITECTURE.md     # System design and rationale
│   ├── LLM.md              # LLM-friendly tool reference and prompts
│   └── SECURITY.md         # Threat model and best practices
├── examples/
│   ├── claude-desktop-config.json
│   └── basic-usage.md
├── site/
│   └── index.html          # Marketing site (deployable to GitHub Pages)
├── README.md
├── LICENSE
├── package.json
└── tsconfig.json
```

---

## Contributing

PRs welcome on chain support, additional token shorthands, and tooling improvements. The fee model is not negotiable. PRs that add fee bypass paths or alter the canonical factory pattern will be closed.

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for details.

---

## License

MIT. Use it, fork it, ship it. The on-chain protocol fee is enforced by the contracts, not by the license.

---

## Links

- Documentation: [`docs/`](./docs)
- LLM tool reference: [`docs/LLM.md`](./docs/LLM.md)
- Architecture: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- Security: [`docs/SECURITY.md`](./docs/SECURITY.md)
- Smart contracts: [`contracts/`](./contracts)
- MCP specification: [modelcontextprotocol.io](https://modelcontextprotocol.io)
