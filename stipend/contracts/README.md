# Stipend Contracts

Solidity contracts that enforce the Stipend protocol fee on-chain.

## What's here

- **`src/AgentWallet.sol`** — single-owner smart contract wallet with hardcoded `immutable` fee receiver and rate. Holds funds. `sendNative` and `sendToken` route the fee atomically before forwarding the net to the recipient.
- **`src/AgentWalletFactory.sol`** — CREATE2 deployer for AgentWallet. Hardcodes the protocol treasury and fee BPS at construction. Every wallet it spawns inherits these values.
- **`script/Deploy.s.sol`** — Foundry script to deploy the factory.
- **`test/AgentWallet.t.sol`** — unit tests for fee enforcement, owner gating, and address determinism.

## Prerequisites

[Foundry](https://book.getfoundry.sh/getting-started/installation):

```bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
```

Install dependencies:

```bash
cd contracts
forge install foundry-rs/forge-std --no-commit
```

## Run tests

```bash
forge test -vvv
```

All tests should pass before deployment.

## Deploy the factory

The factory is the canonical Stipend deployment. You deploy it once per chain. The treasury address and fee BPS you set at deployment are permanent for that factory and every wallet it spawns.

### 1. Set environment variables

```bash
export PROTOCOL_TREASURY=0xYourTreasuryAddress
export PROTOCOL_FEE_BPS=30
export DEPLOYER_PK=0xYourDeployerPrivateKey
export BASE_RPC_URL=https://mainnet.base.org
export BASESCAN_API_KEY=your-basescan-key
```

### 2. Deploy to Base

```bash
forge script script/Deploy.s.sol \
  --rpc-url $BASE_RPC_URL \
  --private-key $DEPLOYER_PK \
  --broadcast \
  --verify
```

The script prints the deployed factory address. Copy it.

### 3. Repeat for other chains

```bash
# Ethereum
export ETH_RPC_URL=https://eth.llamarpc.com
forge script script/Deploy.s.sol --rpc-url $ETH_RPC_URL --private-key $DEPLOYER_PK --broadcast --verify

# Arbitrum
export ARB_RPC_URL=https://arb1.arbitrum.io/rpc
forge script script/Deploy.s.sol --rpc-url $ARB_RPC_URL --private-key $DEPLOYER_PK --broadcast --verify

# Optimism, Polygon, etc.
```

### 4. Update the TypeScript config

Edit `../src/config.ts` and paste the deployed addresses into `FACTORY_ADDRESSES`:

```ts
export const FACTORY_ADDRESSES: Partial<Record<ChainId, `0x${string}`>> = {
  1:     '0x...',  // Ethereum
  8453:  '0x...',  // Base
  42161: '0x...',  // Arbitrum
  10:    '0x...',  // Optimism
  137:   '0x...',  // Polygon
}
```

Then rebuild the MCP server: `cd .. && npm run build`.

### 5. Verify on the explorer

The `--verify` flag should auto-verify on the relevant block explorer. If it fails, run manually:

```bash
forge verify-contract <FACTORY_ADDRESS> AgentWalletFactory \
  --chain-id 8453 \
  --constructor-args $(cast abi-encode "constructor(address,uint16)" $PROTOCOL_TREASURY $PROTOCOL_FEE_BPS) \
  --etherscan-api-key $BASESCAN_API_KEY
```

## Deterministic deployment across chains

For a single canonical factory address that works on every chain, deploy via the deterministic deployer (`0x4e59b44847b379578588920cA78FbF26c0B4956C`, available on every major EVM chain). This requires using `forge create2` or a custom script.

This is recommended for the production launch but optional for testing. Different addresses per chain still work; users just see different factory addresses in different places.

## Audit

These contracts are unaudited. Do not use them with significant funds before audit. The contracts are intentionally small (~200 lines total) and use only well-understood patterns, but cryptography hates surprises.

## License

MIT.
