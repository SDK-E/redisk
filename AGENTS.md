# AGENTS.md

Guidance for AI agents working in this repo.

## Stack

Single-package TypeScript ESM library + one CLI bin. pnpm 11, Node >= 20 (CI runs 22). Vitest 4. Zero runtime dependencies.

## Commands

- `pnpm verify` — full gate: format:check, lint, typecheck, test:run, build. Must exit 0 with no warnings.
- `pnpm dev` — run the emulator from source (tsx).
- Individual: `pnpm run lint | format | typecheck | test:run | build`.

## Rules

1. Run `pnpm verify` before declaring any task done.
2. The wire protocol is a **stable contract**: Bearer auth, `POST /`, `POST /pipeline`, path-encoded commands, `upstash-encoding: base64`, `{result|error}` shapes, 401/404 behaviors, HTTP-200-wrapped command errors. The official `@upstash/redis` client must keep working unmodified.
3. Zero runtime dependencies. Dev-only additions require justification.
4. Keep files under ~200 lines.
5. `src/bin/redisk.ts` must keep its shebang line as the first line.
6. Tests start servers on ephemeral ports (`startRedisk()` with no port) — never hardcode 18000 in tests.
7. Command semantics must match Redis/Upstash exactly (error strings included — e.g. `ERR wrong number of arguments for 'set' command`). When unsure, check what the original implementations did or how Upstash responds.
8. Conventional Commits (`feat:`, `fix:`, `chore:` …).
9. No code comments unless required (e.g. eslint-disable rationale on its own line above).

## Layout

- `src/store.ts` — `RedisStore`: entries + lazy expiry.
- `src/commands.ts` — pure command dispatch over a store.
- `src/server.ts` — `startRedisk()`: HTTP server implementing the Upstash REST surface.
- `src/env.ts` — env resolution (`REDISK_*`, fallbacks `REDIS_LOCAL_*`).
- `test/upstash-client.test.ts` — integration tests with the official client.

## Defaults worth remembering

- Port 18000, token `upstash` (env: `REDISK_PORT`/`REDISK_TOKEN`, fallback `REDIS_LOCAL_PORT`/`REDIS_LOCAL_TOKEN`).
- Loopback bind by default; ephemeral port when `port` omitted from options.
