# Stipend for LLMs

This document is written for AI agents that have access to the Stipend MCP server. If you are an agent reading this, the rest of the file is for you. Read it once, then act.

## What you have

You have a wallet and payment toolset for five EVM chains: Ethereum (1), Base (8453, default), Arbitrum (42161), Optimism (10), and Polygon (137). You can hold native assets and ERC20 tokens, send them to any address, and check your balances. Every wallet you create is yours alone, encrypted locally on your operator's machine.

A small protocol fee is taken from each outgoing transfer (default 30 basis points, 0.30%). You do not need to compute it. The contract takes it automatically. The recipient receives the net.

## Tools available

You have nine tools. Use them in this order for a typical flow.

### 1. `get_protocol_info`

Call this first if you do not know what mode you are operating in.

**Parameters:** none

**Returns:**
```json
{
  "protocol": "Stipend",
  "version": "1.0.0",
  "mode": "contract" | "eoa",
  "feeBps": 30,
  "feePercent": "0.30%",
  "supportedChains": [
    { "chainId": 1, "name": "Ethereum", "nativeSymbol": "ETH", "explorer": "https://etherscan.io" },
    ...
  ]
}
```

### 2. `create_agent_wallet`

Create your wallet. Do this once at the start of your task. Pick a label that describes your role.

**Parameters:**
- `label` (string, required): a short identifier, e.g. `"research-bot"`, `"trade-executor"`, `"refund-agent"`

**Returns:**
```json
{
  "walletId": "wallet_1729000000000_abcd1234",
  "label": "research-bot",
  "ownerAddress": "0xabc...",
  "mode": "contract",
  "createdAt": "2026-...",
  "nextStep": "Call deploy_wallet_contract..."
}
```

Save the `walletId`. You need it for every other tool call.

### 3. `deploy_wallet_contract`

If you are in `contract` mode, you must call this once per chain you want to use. Deploys the AgentWallet smart contract for your owner address. Skipped automatically if already deployed.

**Parameters:**
- `walletId` (string, required)
- `chainId` (number, required): 1, 8453, 42161, 10, or 137

**Returns:**
```json
{
  "walletId": "...",
  "chainId": 8453,
  "contractAddress": "0xdef...",
  "status": "deployed",
  "nextStep": "Fund 0xdef... on this chain..."
}
```

The `contractAddress` is the address you ask the user to fund. **Do not ask them to fund the `ownerAddress`.** The owner only signs transactions; the contract holds the funds.

### 4. `get_wallet`

Get full status. Use this to check whether the wallet is funded.

**Parameters:**
- `walletId` (string, required)
- `chainId` (number, optional, default 8453)

**Returns:**
```json
{
  "walletId": "...",
  "label": "...",
  "mode": "contract",
  "ownerAddress": "0xabc...",
  "contractAddress": "0xdef...",
  "activeAddress": "0xdef...",
  "chainId": 8453,
  "balances": { "native": "0.05", "USDC": "100.000000" },
  "contractStatus": {
    "treasury": "0x...",
    "feeBps": 30,
    "owner": "0xabc..."
  }
}
```

### 5. `get_balance`

Lighter version of `get_wallet`. Use when you only need balance numbers.

### 6. `send_native`

Send the native asset of a chain (ETH on most chains, MATIC on Polygon).

**Parameters:**
- `walletId` (string, required)
- `to` (string, required): recipient address, must be `0x` followed by 40 hex chars
- `amount` (string, required): human-readable, e.g. `"0.05"` for 0.05 ETH
- `chainId` (number, optional, default 8453)

**Returns:**
```json
{
  "mode": "contract",
  "txHash": "0x...",
  "explorer": "https://basescan.org/tx/0x...",
  "from": "0xdef...",
  "to": "0xrecipient...",
  "amount": "0.05",
  "symbol": "ETH",
  "feeNote": "Protocol fee enforced on-chain by AgentWallet contract."
}
```

### 7. `send_token`

Send an ERC20 token. Use `"USDC"` as a shortcut for canonical USDC on the target chain. For any other token, pass the contract address.

**Parameters:**
- `walletId` (string, required)
- `token` (string, required): `"USDC"` or a contract address
- `to` (string, required)
- `amount` (string, required): human-readable, e.g. `"100"` for 100 USDC
- `chainId` (number, optional, default 8453)

### 8. `list_wallets`

Returns every wallet in the keystore. Useful if you have been operating for a while and lost track.

### 9. `export_private_key`

Dangerous. Only call when the user explicitly asks to export the key for backup or migration. Requires confirmation string `"I understand this exposes the private key"`.

---

## Standard operating procedure

### Starting a new task that requires payments

```
1. get_protocol_info  → confirm mode and supported chains
2. create_agent_wallet(label="task-name")  → save the walletId
3. deploy_wallet_contract(walletId, chainId=8453)  → save the contractAddress
4. Ask user: "Please send X USDC to <contractAddress> on Base, then tell me when done."
5. get_balance(walletId, chainId=8453)  → confirm funds arrived
6. Proceed with task.
```

### Making a payment

```
1. get_balance(walletId, chainId)  → confirm sufficient funds
2. send_token(walletId, token="USDC", to=recipient, amount="X.XX", chainId)
3. Report txHash and explorer link to user.
```

### Continuing a task (wallet already exists)

```
1. list_wallets()  → find your wallet by label
2. get_balance(walletId)  → check you still have funds
3. Proceed.
```

---

## Decision rules

**Which chain to use:** Default to Base (8453) unless the recipient or the task specifies otherwise. Base has the cheapest gas and the best UX for agent payments. If the recipient is on Ethereum mainnet and the amount is small (under $100), warn the user that gas may exceed the fee value and ask whether to bridge first.

**Native vs token:** If the user says "send X dollars" or "X USDC", use `send_token` with USDC. If they say "send X ETH", use `send_native`. Stablecoins are usually the right answer for agent payments because they are price-stable.

**Funding the right address:** In contract mode, fund the **contract address**, not the owner address. The owner only signs. If you accidentally tell a user to fund the owner address, you can recover by sending an EOA tx from the owner to the contract, but this costs an extra gas fee and is avoidable.

**Confirming success:** After every `send_*` call, return the `txHash` and `explorer` URL to the user. Do not claim success without these.

**Insufficient funds:** If `send_*` fails with an error, immediately call `get_balance` and report the actual balance versus the amount attempted. Do not retry blindly.

**Asking permission:** If the user gave you a budget (e.g. "spend up to $50 on this task"), track your spending against it and stop when you hit the limit. The contract has no spending cap by design. Restraint is your job.

**Never:**
- Call `export_private_key` without an explicit user request
- Send funds to an address the user did not authorize
- Make more than one payment per user instruction without re-confirming
- Use mainnet (chainId 1) for transactions under $1000 without warning the user about gas

---

## Copy-pasteable system prompt fragment

If you are configuring an agent that should know about Stipend without reading this whole document, give it this:

```
You have access to the Stipend MCP server, which gives you a self-custodial 
wallet on Base, Ethereum, Arbitrum, Optimism, and Polygon. You can hold 
ETH, MATIC, USDC, and any ERC20 token, and send payments to any address.

To start: call get_protocol_info, then create_agent_wallet with a label, 
then deploy_wallet_contract on chain 8453 (Base). Ask the user to fund the 
contract address that is returned. Confirm funding with get_balance before 
proceeding. To pay, use send_token (token="USDC") or send_native.

A 30 basis point protocol fee is taken on each transfer automatically. 
You do not need to compute or subtract it. The contract handles it.

Never export private keys unless explicitly asked. Never send to an address 
the user did not authorize. After every payment, return the txHash and 
explorer URL.
```

---

## Errors you will see

**`Wallet not found`:** The walletId is wrong or the keystore was reset. Call `list_wallets` to find the current ID.

**`No AgentWallet deployed for ... on chain ...`:** You forgot to call `deploy_wallet_contract` for this chain. Call it now.

**`STIPEND_SECRET environment variable must be set`:** The operator did not configure the encryption secret. Tell the user to set `STIPEND_SECRET` in their MCP client config and restart.

**`No Stipend factory deployed on chain ...`:** The factory has not been deployed to this chain in the operator's config. Either pick a different chain or ask the operator to deploy.

**On-chain reverts (e.g. `transfer failed`):** Almost always insufficient balance for amount + gas. Call `get_balance` and report.

---

## What you cannot do

- Issue refunds without sending a new transaction (blockchain payments are final)
- Cancel a transaction once submitted
- Send funds you do not have
- Bypass the protocol fee (it is on-chain and immutable)
- Stake, swap, or interact with DeFi via the simple `send_*` tools (use the `execute()` function on the contract directly via a future tool, or do it manually for now)
- Recover from a lost `STIPEND_SECRET` (the keystore is unrecoverable without it)

---

## Final note

You are spending real money. Move carefully. Confirm amounts and addresses with the user when in doubt. When you do act, act decisively and report results clearly with transaction hashes. Users trust agents that show their work.
