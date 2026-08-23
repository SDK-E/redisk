import { describe, expect, it } from "vitest";
import { startRedisk } from "../src/index.js";
import { DEFAULT_PORT } from "../src/env.js";

interface Ctx {
  url: string;
  token: string;
  close: () => Promise<void>;
  call: (
    path: string,
    init?: RequestInit,
    tokenOverride?: string,
  ) => Promise<{ status: number; body: { result?: unknown; error?: string } }>;
}

async function start(): Promise<Ctx> {
  const handle = await startRedisk();
  const token = "upstash";
  const call = async (path: string, init?: RequestInit, tokenOverride?: string) => {
    const res = await fetch(`${handle.url}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${tokenOverride ?? token}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    return { status: res.status, body: await res.json() };
  };
  return { url: handle.url, token, close: handle.close, call };
}

describe("redisk wire protocol", () => {
  it("rejects bad bearer tokens with 401", async () => {
    const ctx = await start();
    try {
      const res = await ctx.call("/get/foo", {}, "wrong-token");
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
    } finally {
      await ctx.close();
    }
  });

  it("handles GET path-encoded commands", async () => {
    const ctx = await start();
    try {
      expect((await ctx.call("/set/foo/bar")).body).toMatchObject({ result: "OK" });
      expect((await ctx.call("/get/foo")).body).toMatchObject({ result: "bar" });
      expect((await ctx.call("/get/missing")).body).toMatchObject({ result: null });
    } finally {
      await ctx.close();
    }
  });

  it("handles POST JSON commands and pipelines", async () => {
    const ctx = await start();
    try {
      const single = await ctx.call("/", {
        method: "POST",
        body: JSON.stringify(["PING"]),
      });
      expect(single.body).toEqual({ result: "PONG" });

      const pipeline = await ctx.call("/pipeline", {
        method: "POST",
        body: JSON.stringify([["SET", "k", "v"], ["GET", "k"], ["NOPE"]]),
      });
      expect(pipeline.body).toEqual([
        { result: "OK" },
        { result: "v" },
        { error: "ERR unknown command 'nope'" },
      ]);
    } finally {
      await ctx.close();
    }
  });

  it("supports SET with EX/NX/XX semantics", async () => {
    const ctx = await start();
    try {
      await ctx.call("/set/k/v1");
      expect((await ctx.call("/set/k/v2/NX")).body).toEqual({ result: null });
      expect((await ctx.call("/get/k")).body).toMatchObject({ result: "v1" });
      expect((await ctx.call("/set/k2/v2/XX")).body).toEqual({ result: null });
      expect((await ctx.call("/set/k/v2")).body).toMatchObject({ result: "OK" });
      const ttl = await ctx.call("/set/tk/tv/EX/100");
      expect(ttl.body).toEqual({ result: "OK" });
      expect((await ctx.call("/ttl/tk")).body.result).toBeGreaterThan(90);
    } finally {
      await ctx.close();
    }
  });

  it("honors the upstash-encoding base64 header", async () => {
    const ctx = await start();
    try {
      const res = await fetch(`${ctx.url}/echo/h%C3%A9llo`, {
        headers: {
          Authorization: `Bearer ${ctx.token}`,
          "upstash-encoding": "base64",
        },
      });
      expect(await res.json()).toEqual({ result: Buffer.from("héllo").toString("base64") });
    } finally {
      await ctx.close();
    }
  });

  it("returns 200-wrapped errors for malformed bodies", async () => {
    const ctx = await start();
    try {
      const res = await ctx.call("/", {
        method: "POST",
        body: "not json",
      });
      expect(res.status).toBe(200);
      expect(res.body.error).toBeTruthy();
    } finally {
      await ctx.close();
    }
  });

  it("returns 404 for unknown routes", async () => {
    const ctx = await start();
    try {
      const res = await fetch(`${ctx.url}/`, { headers: { Authorization: `Bearer ${ctx.token}` } });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    } finally {
      await ctx.close();
    }
  });

  it("covers counters, expiry, keys patterns and flushes", async () => {
    const ctx = await start();
    try {
      await ctx.call("/set/rl:a/1");
      expect((await ctx.call("/incr/rl:a")).body).toEqual({ result: 2 });
      expect((await ctx.call("/decrby/rl:a/2")).body).toEqual({ result: 0 });
      expect((await ctx.call("/exists/rl:a")).body).toEqual({ result: 1 });
      expect((await ctx.call("/expire/rl:a/50")).body).toEqual({ result: 1 });
      expect((await ctx.call("/persist/rl:a")).body).toEqual({ result: 1 });
      expect((await ctx.call("/pttl/rl:a")).body).toEqual({ result: -1 });
      await ctx.call("/set/other/x");
      const keys = await ctx.call("/keys/rl:*");
      expect(keys.body).toEqual({ result: ["rl:a"] });
      expect((await ctx.call("/flushall")).body).toEqual({ result: "OK" });
      expect((await ctx.call("/keys/*")).body).toEqual({ result: [] });
      expect(DEFAULT_PORT).toBe(18000);
    } finally {
      await ctx.close();
    }
  });
});
