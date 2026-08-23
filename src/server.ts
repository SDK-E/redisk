import { createServer, type IncomingMessage, type Server } from "node:http";
import { handleCommand } from "./commands.js";
import { RedisStore } from "./store.js";

export interface RediskOptions {
  port?: number;
  token?: string;
  host?: string;
  log?: boolean;
}

export interface RediskHandle {
  url: string;
  close(): Promise<void>;
}

type Outcome = { result?: unknown; error?: string };

function authorize(req: IncomingMessage, token: string): boolean {
  const header = req.headers.authorization ?? "";
  return header === `Bearer ${token}`;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8");
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

export function encodeBase64(value: unknown): unknown {
  if (typeof value === "string") return Buffer.from(value, "utf8").toString("base64");
  if (Array.isArray(value)) return value.map(encodeBase64);
  return value;
}

function dispatch(store: RedisStore, commands: string[][], base64: boolean): Outcome[] {
  const outcomes: Outcome[] = [];
  for (const [command, ...args] of commands) {
    try {
      const result = handleCommand(store, String(command).toUpperCase(), args.map(String));
      outcomes.push({ result: base64 ? encodeBase64(result) : result });
    } catch (error) {
      outcomes.push({ error: error instanceof Error ? error.message : "ERR internal" });
    }
  }
  return outcomes;
}

export function startRedisk(options: RediskOptions = {}): Promise<RediskHandle> {
  const store = new RedisStore();
  const token =
    options.token ?? process.env.REDISK_TOKEN ?? process.env.REDIS_LOCAL_TOKEN ?? "upstash";
  const host = options.host ?? process.env.REDISK_HOST ?? "127.0.0.1";
  const log = options.log ?? true;

  const server: Server = createServer((req, res) => {
    void (async () => {
      if (!authorize(req, token)) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }

      const url = new URL(req.url ?? "/", `http://127.0.0.1`);
      const base64 = req.headers["upstash-encoding"] === "base64";
      try {
        if (req.method === "POST" && (url.pathname === "/" || url.pathname === "/pipeline")) {
          const body = JSON.parse(await readBody(req));
          const commands: string[][] = Array.isArray(body?.[0]) ? body : [body];
          const outcomes = dispatch(store, commands, base64);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(url.pathname === "/pipeline" ? outcomes : outcomes[0]));
          return;
        }

        if (req.method === "GET" || req.method === "POST") {
          const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
          if (segments.length > 0) {
            const [outcome] = dispatch(store, [segments], base64);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(outcome));
            return;
          }
        }

        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Not found" }));
      } catch (error) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: error instanceof Error ? error.message : "ERR internal",
          }),
        );
      }
    })();
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("redisk: listen failed"));
        return;
      }
      if (log) {
        console.log(
          `redisk: Upstash-compatible API on http://127.0.0.1:${address.port} (token: ${token})`,
        );
      }
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise<void>((resolveClose) => {
            server.close(() => resolveClose());
          }),
      });
    });
  });
}
