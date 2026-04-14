# Security

Stipend lets autonomous software spend real money. This document covers the threat model, the safeguards in place, and the operator practices required to use it safely.

## Trust boundaries

There are four boundaries to think about:

1. **Operator ↔ machine.** Whoever runs the Stipend MCP server can drain every wallet it manages by issuing tool calls. This is the same trust you place in any local wallet software (MetaMask, Rabby, Frame).

2. **Machine ↔ keystore.** The keystore is encrypted with AES-256-GCM. A snapshot of `~/.stipend/keystore.json` alone is useless. With the secret, it is everything.

3. **Operator ↔ MCP client.** Whatever client (Claude Desktop, Cline, custom agent) is connected to Stipend can call any tool. The operator is implicitly trusting the client to issue correct tool calls.

4. **Client ↔ agent.** The agent inside the client decides what payments to make. The operator is trusting the agent's judgment within whatever budget it has been funded with.

Stipend is secure at boundary 2 (cryptographic) and provides hooks for the operator to enforce boundaries 1, 3, and 4. The operator is responsible for actually enforcing them.

## What Stipend does for you

**Encrypted at rest.** All private keys in `~/.stipend/keystore.json` are encrypted with AES-256-GCM. The encryption key is derived from `STIPEND_SECRET` via scrypt with cost parameters that make brute force expensive.

**Per-agent isolation.** Every wallet has its own owner key. Compromising one agent's keystore record does not expose other agents.

**On-chain fee enforcement.** In contract mode, the protocol fee receiver and rate are `immutable` Solidity values. They cannot be changed after deployment, even by the contract owner, even by the factory deployer.

**Owner-only execution.** AgentWallet's `sendNative`, `sendToken`, and `execute` are gated by `msg.sender == owner`. No one else can move funds out of the contract.

**Replay protection.** Every successful execution increments a nonce. Future signature-based authorization can use this nonce to prevent replay (v1 uses direct EOA calls, which are replay-protected by Ethereum's standard nonce mechanism).

**Hard fee ceiling.** The factory rejects fee rates above 1000 basis points (10%). Even a malicious factory deployer cannot set a runaway fee.

**Confirmation required for key export.** `export_private_key` rejects calls without the exact confirmation string. This prevents an agent from exporting keys via a misinterpreted user request.

## What Stipend does NOT do

**Spending limits.** AgentWallet has no per-transaction or per-day cap. If the agent decides to send everything, the contract sends everything. Limits must be enforced at the funding layer (only fund what you are willing to lose) or at the agent layer (system prompt, user-side budget tracking).

**Multisig.** v1 is single-owner. Compromise of the owner key is total loss for that wallet. Multisig owner support may come in v2.

**Withdrawal delays.** No timelock. Sends are instant.

**Address whitelisting.** The agent can send to any address. If you want to restrict the recipient set, do it in the agent's system prompt or via a wrapping layer that proxies tool calls.

**Hardware wallet support.** v1 keys are software-only. Hardware-signing support may come in v2.

**Encrypted RPC traffic.** RPC calls go to the URLs you configure. Use HTTPS endpoints. Do not use a malicious RPC; it can lie about state and balances.

## Operator checklist

Before running Stipend with real funds:

- [ ] Generate `STIPEND_SECRET` with `openssl rand -base64 32`
- [ ] Store the secret in a password manager or OS keychain, not in plaintext config
- [ ] Set the secret as an environment variable in your MCP client config, not in a shell rc file
- [ ] Verify the keystore path (`~/.stipend/keystore.json` by default) is on an encrypted disk
- [ ] Back up the keystore file AND the secret to a separate secure location
- [ ] Use a dedicated machine or user account if you are running large amounts
- [ ] Use HTTPS RPC endpoints, prefer paid providers (Alchemy, Infura, QuickNode) over free public ones for production
- [ ] Fund agent wallets only with what you can afford to lose to a misbehaving agent
- [ ] Read the agent's system prompt to confirm it has spending guidelines
- [ ] Set up basscan/etherscan email alerts on agent contract addresses for visibility
- [ ] Test the full flow on testnet or with $1 amounts before scaling

## Threat scenarios

### Scenario 1: Agent goes off-script and sends to wrong address

**Risk:** Loss of the funds sent.

**Mitigation:** The agent's system prompt should require user confirmation for new recipient addresses. Stipend cannot enforce this; the prompt and the agent's training do.

### Scenario 2: Compromised MCP client

**Risk:** Total loss. A compromised client can call `send_token` arbitrarily.

**Mitigation:** Treat the MCP client like a hot wallet. Run it on a clean machine, do not install untrusted MCP servers alongside Stipend, audit the client codebase if self-hosted.

### Scenario 3: Stolen keystore file (without secret)

**Risk:** None directly. The file is AES-256-GCM encrypted.

**Mitigation:** Already in place. Just do not leak the secret too.

### Scenario 4: Stolen keystore file AND secret

**Risk:** Total loss.

**Mitigation:** Treat the secret with the same care as a master password. Do not commit, do not share, do not paste into chat windows.

### Scenario 5: Lost secret

**Risk:** All funds in agent wallets are unrecoverable. The keystore cannot be decrypted.

**Mitigation:** Back up the secret. Test the backup. The keystore is useless without it.

### Scenario 6: Agent prompt injection from a payment recipient

A recipient sends a payment to the agent's wallet with a malicious memo or interaction that, when surfaced to the agent, instructs it to drain its wallet to the attacker's address.

**Risk:** Total loss of the agent's wallet.

**Mitigation:** Stipend does not surface arbitrary on-chain memos to the agent. It only returns structured data from its tool calls. The agent's broader context (web search, email, etc.) is the more likely attack surface. Defend at the agent level, not the wallet level.

### Scenario 7: RPC provider returns false data

**Risk:** Agent makes decisions based on incorrect balances, possibly attempting impossible transactions.

**Mitigation:** Failed transactions revert on-chain at execution time. The worst case is wasted gas, not lost funds. Use trusted RPC providers and consider redundancy.

### Scenario 8: Smart contract bug in AgentWallet

**Risk:** Funds locked or stolen depending on the bug.

**Mitigation:** v1 contracts are intentionally simple (200 lines total) and use only well-understood Solidity patterns. They should be audited before being entrusted with significant funds. The test suite in `contracts/test/` covers the fee enforcement, owner gating, and address determinism. An audit is a prerequisite for the canonical mainnet deployment.

## Reporting issues

Security issues should not be filed as public GitHub issues. Email security disclosures to [your-email-here] with details and PoC where possible. We will respond within 72 hours and coordinate disclosure.

## Audit status

v1 is unaudited. The canonical Stipend factory deployment will not happen until an audit is complete. EOA mode and contract mode against a self-deployed factory can be used at the operator's own risk before audit.

## Cryptographic primitives

- **Symmetric encryption:** AES-256-GCM (Node `crypto`)
- **Key derivation:** scrypt with `N=16384, r=8, p=1` (Node default), 32-byte output, fixed protocol salt
- **Address generation:** secp256k1 via viem's `generatePrivateKey`/`privateKeyToAccount`
- **CREATE2:** standard Ethereum opcode, init code hash + salt determinism
- **Random:** Node `crypto.randomBytes` (CSPRNG)

No homegrown crypto. No custom curves. No exotic schemes.
