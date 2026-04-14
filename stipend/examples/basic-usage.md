# Basic usage

A walkthrough of using Stipend with Claude Desktop.

## 1. Install and configure

```bash
npm install -g stipend
```

Generate an encryption secret:

```bash
openssl rand -base64 32
# → eg. "K8jH4d2nR9pQ7vL3mY5xZ1cF6sN0bV8wU2tA4eM7rI="
```

Edit your Claude Desktop MCP config (see `claude-desktop-config.json` in this folder for the template) and paste the secret into `STIPEND_SECRET`. Restart Claude Desktop.

## 2. First conversation

Open Claude Desktop and start a new chat. Try this:

> Hey Claude, I want to set up a Stipend wallet for a research agent. Can you create one and deploy it on Base?

Claude should:
1. Call `create_agent_wallet` with `label: "research-agent"`
2. Call `deploy_wallet_contract` with that wallet ID and `chainId: 8453`
3. Tell you the contract address to fund

Example output:

> I've created a wallet labeled "research-agent" and deployed its smart contract on Base.
>
> **Contract address:** `0xAbC...123`
>
> Send some ETH (for gas) and USDC (for payments) to this address from any wallet. Once funded, I can spend from it on your behalf.

## 3. Fund the wallet

From your personal wallet (MetaMask, Rabby, etc.), send a small amount of ETH and USDC on Base to the contract address Claude gave you.

For first-time testing, $5 of USDC and $1 of ETH is plenty.

## 4. Confirm and pay

> Can you check the balance and then send 2 USDC to 0xRecipientAddressHere?

Claude:
1. Calls `get_balance` to confirm
2. Calls `send_token` with token `"USDC"`, the recipient, and amount `"2"`
3. Returns the transaction hash and explorer link

> Balance confirmed: 5 USDC, 0.001 ETH on Base.
>
> Sent 2 USDC to 0xRecipient...
>
> Transaction: https://basescan.org/tx/0x...

The protocol fee (0.30%, or 0.006 USDC) is taken automatically inside the smart contract before the recipient receives the net 1.994 USDC.

## 5. Verify on-chain

Open the explorer link. You should see:
- The transaction from your contract address
- An ERC20 transfer of 1.994 USDC to the recipient
- An ERC20 transfer of 0.006 USDC to the protocol treasury
- All in a single transaction

That's the unforkable part. There is no client-side fee logic to remove. The fee was enforced by the contract itself.

## 6. Multiple wallets

You can create as many wallets as you want, each with its own label and isolated from the others.

> Create another Stipend wallet for trading on Arbitrum, label it "trade-bot", and deploy it.

Claude calls `create_agent_wallet({ label: "trade-bot" })` then `deploy_wallet_contract({ walletId, chainId: 42161 })`.

> List all my wallets.

Claude calls `list_wallets()` and returns a structured list.

## 7. Same wallet, multiple chains

A single wallet (one owner key) can have AgentWallet contracts deployed on multiple chains. Each chain's contract is a separate deployment, but they share the same owner.

> Also deploy the research-agent wallet on Arbitrum.

Claude calls `deploy_wallet_contract({ walletId, chainId: 42161 })`. Now the wallet has contract addresses on both Base and Arbitrum, and you can fund and spend on either.

## 8. Backup

To back up a wallet for migration or disaster recovery:

> Export the private key for research-agent. I understand this exposes the private key.

Claude calls `export_private_key` with the confirmation string and returns the hex key. Store it offline. With this key, you can re-import the wallet on another machine or recover the contract from a different runtime.

## Troubleshooting

**`STIPEND_SECRET environment variable must be set`** — the secret is missing from your MCP config. Check that it's in the `env` block, not somewhere else, and restart Claude Desktop.

**`No Stipend factory deployed on chain ...`** — the factory address for that chain is not in `src/config.ts`. Either pick a chain that has one (Base by default), or deploy the factory yourself per `contracts/README.md`.

**Transaction fails with "transfer failed"** — usually insufficient balance for amount + gas. Call `get_balance` and confirm.

**Claude says it can't see Stipend tools** — restart Claude Desktop completely. The MCP server only loads on startup. If still missing, check the Claude logs for stderr from the `stipend` server.
