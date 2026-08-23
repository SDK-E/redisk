# Contributing to redisk

Thanks for your interest in contributing!

## Ground rules

- redisk is a **local development tool**. Features that make sense only in production are out of scope (persistence, replication, clustering, pub/sub fan-out, …).
- The wire protocol documented in the README is a **stable contract**. The official `@upstash/redis` client is the compatibility oracle — behavior must match real Upstash REST semantics.
- New commands are welcome if they follow Redis/Upstash semantics exactly; include tests against the real client where practical.

## Getting started

```sh
git clone https://github.com/SDK-E/redisk.git
cd redisk
pnpm install
pnpm verify   # format + lint + typecheck + test + build
```

## Before opening a PR

1. Add or update tests for any behavior change.
2. `pnpm verify` must pass locally with no warnings.
3. Keep source files under ~200 lines — split rather than grow.
4. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, …).
5. Update the README for any user-facing change (commands, env vars, ports).

## Releasing

Maintainers tag releases with `vX.Y.Z`; CI publishes to npm with provenance (see `.github/workflows/release.yml`).

## Reporting bugs

Open a [bug report](https://github.com/SDK-E/redisk/issues/new?template=bug_report.yml) with your redisk version, Node version and reproduction steps.
