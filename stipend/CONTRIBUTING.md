# Contributing

Thanks for your interest. Stipend is a small focused project with strong opinions about scope. Read this before opening a PR.

## What we accept

**Bug fixes.** Anything that makes Stipend behave more correctly is welcome. Include a test if the bug is non-obvious.

**New chain support.** Adding a new EVM chain is usually a single config entry plus a factory deployment. We accept any chain that has native USDC and reasonable RPC availability. Open an issue first to confirm interest.

**New token shorthands.** USDT, DAI, etc. could join `USDC` as named shortcuts. Open a PR with the addresses and reasoning.

**Documentation improvements.** Clearer docs, more examples, better LLM instructions.

**Tooling.** Linters, CI, test infrastructure, build improvements.

**Security improvements.** Hardening the keystore, improving the threat model, additional safety checks. Coordinate via email first.

## What we don't accept

**Fee bypasses.** Any PR that adds a way to skip the protocol fee in contract mode will be closed. The fee is the funding model.

**Alternative factories pointing at different treasuries.** Forks are welcome, but the canonical config in this repo points at the canonical factory addresses.

**Custodial integrations.** Stipend is self-hosted. We will not add hooks to send keys to remote services.

**Closed-source dependencies.** All dependencies must be MIT, Apache 2.0, BSD, or similar.

**Feature creep.** Stipend is a wallet and payment server. It is not a DEX, not a yield aggregator, not an indexer. Features that belong in a different layer of the stack should live in a different project that uses Stipend.

## Workflow

1. Open an issue describing what you want to change before writing significant code.
2. Fork the repo, branch from `main`.
3. Make your changes.
4. Run `npm run typecheck` and `npm run build` to confirm clean compile.
5. For contract changes, run `forge test` in `contracts/`.
6. Open a PR referencing the issue.
7. Be patient; reviews are not instant.

## Code style

TypeScript with strict mode. No `any` unless absolutely necessary (the few that exist in the codebase are due to viem type quirks). Prefer named exports over default exports. Keep tool implementations in `tools/` thin and put logic in `lib/`.

Solidity follows the Foundry default style. Custom errors over `require` strings. `immutable` over `constant` where the value is set in the constructor. Explicit visibility on every function and state variable.

## Tests

TypeScript tests are not yet wired up. PRs that add a Vitest setup are welcome. Solidity tests use Foundry; add tests for new contract behavior in `contracts/test/`.

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
