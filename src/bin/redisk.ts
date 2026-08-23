#!/usr/bin/env node
import { resolvePort, resolveToken } from "../env.js";
import { startRedisk } from "../server.js";

function flagValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  const value = index !== -1 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("-") ? value : undefined;
}

const handle = await startRedisk({
  port: flagValue("--port") ? Number(flagValue("--port")) : resolvePort(),
  token: flagValue("--token") ?? resolveToken(),
  host: flagValue("--host"),
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    handle.close().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  });
}
