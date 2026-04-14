# Stipend — Marketing & Positioning

This document is the source-of-truth for how Stipend is talked about in copy, sales conversations, and distribution. Written for L's voice. Lift directly into tweets, decks, blog posts.

---

## One-line positioning

**Stipend is the wallet and payment layer for AI agents.**

## Two-line positioning

Stipend is an open-source MCP server that gives any AI agent a self-custodial smart contract wallet on five EVM chains. Fees are enforced on-chain, the client is forkable, the protocol is not.

## The 30-second pitch

AI agents are starting to do real economic work. Booking services, paying APIs, settling between each other, executing trades. None of the major agent frameworks ship with a wallet. The choice today is bolt on a custodial provider that requires KYC per agent, or write your own integration. Both are wrong for autonomous systems.

Stipend solves this in one MCP server. Install it, restart Claude, your agent has a wallet on Base. Self-custodial, multi-chain, with on-chain enforced protocol fees that survive forking. The contracts are simple, the keystore is local, the client is MIT.

## The 2-minute pitch

The next ten years of AI is going to be agents transacting with the world on behalf of humans. Research agents paying for paywalled data. Trading agents executing on prediction markets. Customer service agents issuing refunds. Multi-agent systems where one agent contracts another for a task. None of this works without a wallet.

The current options are bad. Custodial providers like Privy or Coinbase Commerce require KYC and an API key per agent, which is fine for a human-supervised app and impossible for a fleet of autonomous agents. Writing your own viem integration works once but is not a standard, so every project reinvents the same wheel.

Stipend is the standard. It is an MCP server, which means it plugs into Claude Desktop, Cline, Continue, and any agent framework that speaks Model Context Protocol, with one config file. It exposes nine tools: create a wallet, deploy it, get balances, send native, send ERC20. The agent calls these tools the same way it calls any other tool. The wallet is a smart contract deployed via a canonical CREATE2 factory, with the protocol fee receiver hardcoded as a Solidity immutable. The client is open source under MIT. The fee enforcement is on-chain, which means forks of the client cannot remove it. To bypass the fee a fork has to deploy its own factory, which makes it a different protocol entirely.

The model is correct. The agent gets isolation per wallet. The user gets self-custody. The operator gets a programmable payment rail. The protocol gets sustainable funding without selling out the open source ethos.

It runs on Base by default because Base has the cheapest gas and native USDC. It supports Ethereum, Arbitrum, Optimism, and Polygon. Adding new chains is a config change and a contract redeployment, no code changes.

## Headlines (copy-paste ready)

- **Give your agent a wallet. Let it spend.**
- **The wallet layer for autonomous agents.**
- **Self-custodial wallets for AI, with fees that survive forking.**
- **Plug it into Claude. Your agent can spend stablecoins.**
- **One MCP server. Five EVM chains. Nine tools. Real money.**
- **AI agents need wallets. Stipend is the wallet.**

## Tweet drafts (lowercase per L style)

**launch tweet:**
> stipend. wallet and payment infrastructure for ai agents. self-hosted mcp server. five evm chains. fees enforced on-chain via immutable smart contracts so forks cannot remove them. open source mit. github.com/YOUR_HANDLE/stipend

**technical tweet:**
> the trick to fees that survive forking is putting them on-chain. stipend wallets are smart contracts with the treasury and rate set as solidity immutables. forks can edit the client all they want; the contract enforces the rules.

**use case tweet:**
> things your agent can now do with stipend installed:
> - pay paywalled apis in usdc
> - settle with another agent
> - execute trades on prediction markets
> - issue refunds
> - manage a defi position
> all from one mcp server. all on-chain.

**positioning tweet:**
> openai and anthropic don't ship wallets with their agents. you either bolt on a custodial provider that wants kyc per agent, or you write your own. both are wrong for autonomous systems. stipend is the third option.

**meta tweet:**
> the next decade of ai is agents transacting with the world. for that you need wallets, payment rails, and identity. wallets and payments are now solved (stipend). identity is the next problem.

## Blog post outline (~1500 words)

**Title:** Why every AI agent needs its own wallet (and how Stipend solves it)

1. **Hook:** A research agent fails to fetch a paywalled paper because the API requires payment. The agent reports back to its user, who then has to manually pay, copy the result back, and resume the agent. This is the future of AI in 2026 and it is broken.

2. **The problem:** AI agents are starting to do economic work, but no major framework ships with a wallet. Survey the current options (custodial APIs, self-built integrations, manual escalation) and explain why each fails for autonomous systems.

3. **What an agent wallet needs:**
   - Self-custodial (no KYC, no per-agent provisioning friction)
   - Multi-chain (settlement happens where the recipient is)
   - Fast (agents work in seconds, not days)
   - Programmable (callable from a tool, not a web form)
   - Isolated (one compromised agent shouldn't drain the others)

4. **Introducing Stipend:** Walk through what it is, how it installs, what tools it exposes. Show the basic flow.

5. **The unforkable fee model:** This is the technical centerpiece. Explain why fee logic in an open source client is naive (forks remove it) and why on-chain enforcement via immutable smart contract wallets actually works. Compare to how Uniswap, Across, and other on-chain protocols handle the same problem.

6. **Use cases:** Three concrete examples — agent commerce, agent-to-agent settlement, autonomous service paywalls.

7. **What's next:** Multisig owner support, hardware wallet signing, more chains, x402 integration. Open call for contributors and audit funding.

8. **CTA:** Install link, GitHub, docs.

## Sales conversation cheat sheet

**For agent framework builders (LangGraph, CrewAI, AutoGen):**
- "Your users are going to start asking for payment capabilities in 2026. Stipend is a drop-in MCP server that gives them this without you having to maintain the wallet code."
- Pitch: integration partnership.

**For AI infra companies (Anthropic, OpenAI, Mistral):**
- "When you eventually ship payment-capable agents, you'll need wallet infrastructure. Stipend is the open standard for that."
- Pitch: ecosystem listing, joint announcement.

**For agentic startups doing real work:**
- "You're going to need to handle payments. Build it once with Stipend or rebuild it three times yourself."
- Pitch: direct adopter, case study.

**For DeFi protocols:**
- "Your protocol's growth is bottlenecked by humans clicking buttons. Agents using Stipend to interact with you 24/7 is the unlock. We integrate via the execute() function."
- Pitch: integration partnership, co-marketing.

**For VCs:**
- "AI agent payments is a category. The infrastructure that wins this becomes the rails for trillions in agent-mediated commerce. Stipend is the open source candidate."
- Pitch: pre-seed or seed for the company building the canonical deployment, audit, and managed service.

## Common objections and answers

**"Why not just use Privy / Coinbase / Magic?"**
Custodial. KYC required. API key per agent. Works for human-supervised products. Does not work for autonomous fleets.

**"Why not just use viem directly?"**
Reinvention every time. No standard for agent fleets. No fee model. No isolation pattern. Stipend is what you would build if you sat down to do it right and only had to do it once.

**"30 basis points is high. Stripe is 2.9%."**
Stripe is 2.9% plus $0.30 fixed plus settlement delays plus chargeback risk plus KYC. Stipend is 30 bps total, instant settlement, no chargebacks, no KYC. The comparison is in our favor.

**"How do I trust the fee won't go up?"**
The fee is `immutable` in the smart contract. It cannot be changed after deployment, even by us. To change it, we would have to deploy a new factory at a new address and migrate users. Existing wallets pay the original rate forever.

**"What if you go down?"**
Stipend has no servers. You self-host. The contracts are on-chain. If we disappeared tomorrow, every existing wallet would still work, every payment would still settle, and the GitHub repo would still build.

**"Is it audited?"**
v1 is unaudited. The contracts are intentionally small (~200 lines total). An audit is a prerequisite for the canonical mainnet deployment. Pre-audit, the code can be used at the operator's own risk for testing or self-deployment.

**"What about regulation?"**
Stipend is software. We do not custody funds. We do not facilitate transfers between named parties. We do not operate a financial service. The protocol is a tool. The same legal status as MetaMask, Rainbow, Rabby, viem, and ethers.js.

## Distribution plan

**Week 1:**
- Publish the GitHub repo public
- Publish the marketing site at stipend.dev (or chosen domain)
- Launch tweet thread
- Submit to MCP server registries (modelcontextprotocol.io, mcp.so, awesome-mcp-servers)
- Post to /r/LocalLLaMA, /r/ClaudeAI, Hacker News (Show HN)
- Publish the launch blog post on Paragraph (@clout) and cross-post to Mirror

**Week 2-4:**
- Reach out to agent framework maintainers (LangGraph, CrewAI, AutoGen) for integration mentions
- Reach out to AI infra newsletters (TLDR AI, Latent Space, The Sequence)
- Direct outreach to 20 agentic startups for adopter case studies
- Conference presence: bring it to EthCC and Consensus Miami

**Week 5+:**
- Audit RFP and selection
- Canonical mainnet deployment
- v1.1 with multisig owner support
- Build relationships with x402 / agent payments standards groups

## Brand assets needed

- Logo wordmark: "STIPEND" in IBM Plex Mono Medium with the Clout-style white→purple→pink→red gradient
- Favicon: a single bracket character `[` in the same gradient, or the letter S
- Social card: 1200×630, dark background, wordmark + tagline "wallet infrastructure for ai agents"
- npm avatar: same as favicon
- README header banner: optional, only if it adds clarity

## Domains to grab

Priority:
- stipend.dev (preferred)
- usestipend.com
- stipendkit.com
- stipend.gg

Avoid: stipend.io (likely taken or expensive), stipend.com (almost certainly taken)
