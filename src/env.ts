export const DEFAULT_PORT = 18000;
export const DEFAULT_TOKEN = "upstash";

export function resolvePort(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.REDISK_PORT ?? env.REDIS_LOCAL_PORT;
  if (!raw) return DEFAULT_PORT;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : DEFAULT_PORT;
}

export function resolveToken(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.REDISK_TOKEN ?? env.REDIS_LOCAL_TOKEN;
  return raw && raw.trim() !== "" ? raw : DEFAULT_TOKEN;
}
