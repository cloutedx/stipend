# Architecture

This document explains how Stipend is put together and why.

## High-level diagram

```
┌────────────────────────────────────────────────────────────────────┐
│                       MCP Client (Claude, etc.)                    │
│                                                                    │
│  Agent reasoning loop calls tools via Model Context Protocol       │
└────────────────────────────────┬───────────────────────────────────┘
                                 │ stdio (JSON-RPC)
                                 ▼
┌────────────────────────────────────────────────────────────────────┐
│                      Stipend MCP Server (TS)                       │
│                                                                    │
│   ┌──────────────┐   ┌──────────────┐   ┌────────────────────┐    │
│   │ tools/       │──▶│ lib/         │──▶│ Local Keystore     │    │
│   │ wallet.ts    │   │ keystore.ts  │   │ AES-256-GCM JSON   │    │
│   │ payments.ts  │   │              │   │ ~/.stipend/        │    │
│   └──────────────┘   └──────────────┘   └────────────────────┘    │
│           │                  │                                     │
│           ▼                  ▼                                     │
│   ┌──────────────┐   ┌──────────────┐                             │
│   │ lib/         │──▶│ lib/chains.ts│                             │
│   │ contracts.ts │   │ viem clients │                             │
│   └──────────────┘   └──────────────┘                             │
└────────────────────────────────┬───────────────────────────────────┘
                                 │ JSON-RPC over HTTP
                                 ▼
┌────────────────────────────────────────────────────────────────────┐
│                     EVM Chain (Base, Ethereum, etc.)               │
│                                                                    │
│   ┌──────────────────────┐         ┌────────────────────────┐     │
│   │ AgentWalletFactory   │────────▶│ AgentWallet (per agent)│     │
│   │ CREATE2 deployer     │  spawns │ immutable fee logic    │     │
│   │ hardcoded treasury   │         │ holds funds            │     │
│   └──────────────────────┘         └─────────┬──────────────┘     │
│                                              │ atomic split       │
│                                              ▼                    │
│                              ┌──────────┐         ┌──────────┐    │
│                              │Treasury  │         │Recipient │    │
│                              │30 BPS    │         │99.70%    │    │
│                              └──────────┘         └──────────┘    │
└────────────────────────────────────────────────────────────────────┘
```

## Layers

### 1. MCP server (TypeScript)

`src/index.ts` is a thin layer that registers nine MCP tools and routes calls to the implementation modules. It uses the official `@modelcontextprotocol/sdk` and exposes itself over stdio. Any MCP-compatible client can spawn it.

### 2. Tool implementations

`src/tools/wallet.ts` and `src/tools/payments.ts` contain the business logic. They are mode-aware: the same tool call routes through the smart contract path in `contract` mode and through direct EOA transactions in `eoa` mode. The MCP layer does not know about modes; it just calls the tool function.

### 3. Library modules

- `lib/keystore.ts` — local encrypted JSON store. AES-256-GCM via Node `crypto`. Key derived from `STIPEND_SECRET` via scrypt with a fixed salt. Stores wallet records with the encrypted owner private key and a per-chain map of deployed contract addresses.

- `lib/chains.ts` — viem client factory. Memoizes public clients per chain. Returns wallet clients on demand from a private key.

- `lib/contracts.ts` — encodes calls to AgentWallet and AgentWalletFactory, broadcasts transactions, waits for receipts.

- `lib/abi.ts` — minimal ABI definitions. Only the functions we actually call.

### 4. Configuration

`src/config.ts` is the single source of truth for chains, RPC URLs, USDC addresses, factory addresses per chain, mode, fee parameters, and keystore path. Everything is overrideable via environment variables.

### 5. Smart contracts

Two Solidity files in `contracts/src/`:

- **`AgentWallet.sol`** — the per-agent smart contract wallet. Single-owner. Holds funds. Three primary methods: `sendNative`, `sendToken`, `execute`. The first two enforce the protocol fee atomically by splitting the amount and routing the fee to `PROTOCOL_TREASURY` before forwarding the net to the recipient. Both `PROTOCOL_TREASURY` and `PROTOCOL_FEE_BPS` are `immutable` constructor parameters, so they cannot be changed after deployment.

- **`AgentWalletFactory.sol`** — CREATE2 deployer for AgentWallet. Hardcodes the same `PROTOCOL_TREASURY` and `PROTOCOL_FEE_BPS` values and passes them to every wallet it spawns. Wallet addresses are deterministic per `(owner, label)`, computed off-chain by `predictAddress()` for confirmation before deployment.

## The wallet creation flow

In contract mode, creating a usable wallet takes two operations:

1. **`create_agent_wallet`** generates an EOA keypair, encrypts the private key with the keystore secret, and stores it locally. This EOA is the **owner**. It does not hold funds. It only signs transactions that go to the AgentWallet contract.

2. **`deploy_wallet_contract`** sends a transaction from the owner EOA to the canonical `AgentWalletFactory` on the target chain, calling `createWallet(owner, salt)`. The factory deploys a new `AgentWallet` via CREATE2 with the owner address baked in. The deployed contract address is stored in the keystore record alongside the owner.

After both steps, the agent has:
- An encrypted owner key locally
- A deployed smart contract wallet on-chain
- The contract address to fund (the owner address holds nothing useful)

## The payment flow

When an agent calls `send_token(walletId, "USDC", recipient, "10.00", 8453)`:

1. `tools/payments.ts` looks up the wallet record and confirms it is in contract mode with a deployed contract on chain 8453.
2. It decrypts the owner private key via `keystore.getPrivateKey()`.
3. It resolves USDC to its canonical Base address from `config.USDC_ADDRESSES`.
4. It calls `lib/contracts.sendTokenViaContract(...)` which:
   - Constructs a viem wallet client for the owner on Base
   - Calls `wallet.writeContract({ address: contractAddress, abi: AGENT_WALLET_ABI, functionName: 'sendToken', args: [usdcAddress, recipient, amount * 10**6] })`
5. The transaction is submitted to Base.
6. On-chain, `AgentWallet.sendToken()` runs:
   - Verifies `msg.sender == owner`
   - Computes `fee = (amount * 30) / 10000`
   - Computes `net = amount - fee`
   - Calls `IERC20(usdc).transfer(PROTOCOL_TREASURY, fee)`
   - Calls `IERC20(usdc).transfer(recipient, net)`
   - Increments the nonce
   - Emits `TokenSent(usdc, recipient, net, fee)`
7. The receipt is awaited and the txHash returned to the agent.

The whole thing is one on-chain transaction. The fee split is atomic. There is no scenario where the user pays the fee but the recipient does not get the net, or vice versa.

## Why CREATE2?

CREATE2 makes the wallet address a deterministic function of `(factory_address, salt, init_code_hash)`. Two consequences:

1. **Address prediction.** An agent can compute its wallet address before deployment and tell the user where to send funds. The wallet does not need to exist yet; the funds can be sent to the predicted address and the contract deployed lazily on first send.

2. **Protocol identity.** Every wallet deployed by the canonical factory is tied to that factory's address forever. A fork that deploys its own factory produces wallets at completely different addresses. There is no collision and no ambiguity about which protocol a given wallet belongs to.

CREATE2 is also useful for cross-chain consistency: deploying the factory at the same address on every chain (using a deterministic deployer like `Create2Deployer` from `0x4e59b44847b379578588920cA78FbF26c0B4956C`) gives users the same factory address everywhere, which is good UX.

## Why not ERC-4337?

ERC-4337 (account abstraction) would have given us features Stipend does not need: paymasters, bundlers, alternative signature schemes, batched UserOperations. The cost is significant complexity, dependency on bundler infrastructure, and gas overhead.

Stipend uses simple smart contract wallets that call themselves via standard EOA-signed transactions. The owner key signs a transaction to the contract, the contract executes the fee split. No bundler, no entrypoint, no UserOperation. Half the gas, none of the moving parts.

If a future version needs gasless transactions or social recovery, migrating to 4337 is a possibility. v1 ships single-owner with EOA signing.

## Why not a single shared treasury contract?

An alternative design: every agent uses a normal EOA wallet, and payments route through a shared `PaymentRouter` contract that takes the fee. This is simpler but worse for two reasons:

1. **Bypass risk.** Agents can call the underlying token contract directly and skip the router. Nothing forces them through the router. The fee is opt-in, which means it does not exist.

2. **No isolation.** All agents share one EOA per user, which means one compromised agent can drain all of them. Per-agent contract wallets give per-agent isolation.

The smart contract wallet pattern fixes both. Each agent has its own contract. The contract's `sendNative` and `sendToken` methods are the only way to move funds out (the owner cannot extract funds by signing a normal ERC20 transfer because the owner does not hold the tokens; the contract does). The fee is enforced by the only path out.

## Why two modes?

`contract` mode is the right answer for production. `eoa` mode exists because:

1. **Bootstrap.** Before the canonical factory is deployed to a chain, contract mode is unavailable. EOA mode lets users start now.

2. **Self-hosting with self-fees.** Some users will run their own Stipend deployment for their own agents and route fees to themselves. They do not need on-chain enforcement because they are both the operator and the treasury.

3. **Testing.** EOA mode is faster for local testing and does not require a contract deployment.

The default is `contract`. EOA is opt-in via `STIPEND_MODE=eoa`.

## Trust model summary

| Component | Trust assumption |
|---|---|
| MCP client | Trusted by the user. Has full tool-call authority. |
| Stipend server | Trusted by the user. Holds keystore. |
| `STIPEND_SECRET` | Trusted by the user. Compromise = total loss. |
| Keystore file | Encrypted at rest. Useless without secret. |
| AgentWalletFactory | Trustless. Bytecode is immutable, fee receiver is `immutable`. |
| AgentWallet | Trustless. Same. |
| RPC providers | Untrusted. Can lie about state but cannot forge signatures. Use multiple for production. |
| Recipient addresses | Trusted by the agent. The agent decides who to pay; Stipend just signs. |

The protocol's trustlessness applies to the on-chain layer. The off-chain layer (the server, the keystore, the secret) requires the same care as any other key-holding software.
