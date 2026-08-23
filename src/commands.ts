import type { RedisStore } from "./store.js";

export function parseInteger(value: string): number | null {
  if (!/^-?\d+$/.test(value)) return null;
  return Number(value);
}

function requireArgs(command: string, args: string[], count: number): void {
  if (args.length < count) {
    throw new Error(`ERR wrong number of arguments for '${command.toLowerCase()}' command`);
  }
}

function patternToRegExp(pattern: string): RegExp {
  const source = `^${pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".")}$`;
  return new RegExp(source);
}

export function handleCommand(store: RedisStore, command: string, args: string[]): unknown {
  const key = args[0] ?? "";

  switch (command) {
    case "PING":
      return args[0] ? args[0] : "PONG";
    case "ECHO":
      return args[0] ?? "";
    case "FLUSHALL":
    case "FLUSHDB":
      store.clear();
      return "OK";
    case "GET":
      return store.get(key)?.value ?? null;
    case "SET": {
      requireArgs("set", args, 2);
      let expiresAt: number | null = null;
      let condition: "nx" | "xx" | null = null;
      for (let i = 2; i < args.length; i += 1) {
        const option = args[i]!.toUpperCase();
        if (option === "EX") {
          const seconds = parseInteger(args[++i] ?? "");
          if (seconds === null || seconds <= 0)
            throw new Error("ERR invalid expire time in 'set' command");
          expiresAt = Date.now() + seconds * 1000;
        } else if (option === "PX") {
          const ms = parseInteger(args[++i] ?? "");
          if (ms === null || ms <= 0) throw new Error("ERR invalid expire time in 'set' command");
          expiresAt = Date.now() + ms;
        } else if (option === "NX") {
          condition = "nx";
        } else if (option === "XX") {
          condition = "xx";
        }
      }
      const existing = store.get(key);
      if (condition === "nx" && existing) return null;
      if (condition === "xx" && !existing) return null;
      store.set(key, args[1]!, expiresAt);
      return "OK";
    }
    case "DEL":
    case "UNLINK": {
      let deleted = 0;
      for (const k of args) {
        if (store.get(k)) {
          store.delete(k);
          deleted += 1;
        }
      }
      return deleted;
    }
    case "EXISTS":
      return args.filter((k) => Boolean(store.get(k))).length;
    case "EXPIRE": {
      const entry = store.get(key);
      if (!entry) return 0;
      const seconds = parseInteger(args[1] ?? "");
      if (seconds === null || seconds <= 0)
        throw new Error("ERR invalid expire time in 'expire' command");
      entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    }
    case "PERSIST": {
      const entry = store.get(key);
      if (!entry || entry.expiresAt === null) return 0;
      entry.expiresAt = null;
      return 1;
    }
    case "TTL": {
      const entry = store.get(key);
      if (!entry) return -2;
      if (entry.expiresAt === null) return -1;
      return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
    }
    case "PTTL": {
      const entry = store.get(key);
      if (!entry) return -2;
      if (entry.expiresAt === null) return -1;
      return Math.max(0, entry.expiresAt - Date.now());
    }
    case "INCR":
    case "DECR":
    case "INCRBY":
    case "DECRBY": {
      const current = parseInteger(store.get(key)?.value ?? "0");
      if (current === null) throw new Error("ERR value is not an integer or out of range");
      const delta = command === "INCR" ? 1 : command === "DECR" ? -1 : parseInteger(args[1] ?? "");
      if (delta === null) throw new Error("ERR value is not an integer or out of range");
      const next =
        command === "INCRBY"
          ? current + delta
          : command === "DECRBY"
            ? current - delta
            : current + delta;
      store.set(key, String(next), store.get(key)?.expiresAt ?? null);
      return next;
    }
    case "KEYS": {
      const regex = patternToRegExp(key ?? "*");
      return store.keys().filter((k) => regex.test(k));
    }
    default:
      throw new Error(`ERR unknown command '${command.toLowerCase()}'`);
  }
}
