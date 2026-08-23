import { Redis } from "@upstash/redis";
import { afterAll, describe, expect, it } from "vitest";
import { startRedisk } from "../src/index.js";

const handles: Array<() => Promise<void>> = [];

async function client(): Promise<{ redis: Redis; close: () => Promise<void> }> {
  const handle = await startRedisk();
  handles.push(handle.close);
  return {
    redis: new Redis({ url: handle.url, token: "upstash" }),
    close: handle.close,
  };
}

afterAll(async () => {
  for (const close of handles.splice(0)) await close();
});

describe("redisk with the official @upstash/redis client", () => {
  it("round-trips strings", async () => {
    const { redis, close } = await client();
    try {
      await redis.set("greeting", "hello world");
      expect(await redis.get("greeting")).toBe("hello world");
      expect(await redis.get("missing")).toBeNull();
    } finally {
      await close();
    }
  });

  it("supports pipelines", async () => {
    const { redis, close } = await client();
    try {
      const results = await redis.pipeline().set("p1", "a").set("p2", "b").get("p1").exec();
      expect(results[0]).toEqual("OK");
      expect(results[2]).toEqual("a");
    } finally {
      await close();
    }
  });

  it("matches rate-limit usage patterns (INCR + EXPIRE + TTL + DEL)", async () => {
    const { redis, close } = await client();
    try {
      const key = "rl:test:sessions";
      expect(await redis.incr(key)).toBe(1);
      expect(await redis.incr(key)).toBe(2);
      await redis.expire(key, 60);
      expect(await redis.ttl(key)).toBeGreaterThan(50);
      expect(await redis.del(key)).toBe(1);
      expect(await redis.ttl(key)).toBe(-2);
    } finally {
      await close();
    }
  });

  it("expires keys set with EX", async () => {
    const { redis, close } = await client();
    try {
      await redis.set("ephemeral", "soon", { ex: 100 });
      expect(await redis.pttl("ephemeral")).toBeGreaterThan(90_000);
      expect(await redis.persist("ephemeral")).toBe(1);
      expect(await redis.pttl("ephemeral")).toBe(-1);
    } finally {
      await close();
    }
  });
});
