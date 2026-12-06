import http from "node:http";
import https from "node:https";
import { PublicUrlError, checkPublicUrl, type ResolveFn, defaultResolve } from "@/lib/badge/ssrf";

export type PublicResponse = {
  finalUrl: string;
  contentType: string;
  body: Buffer;
};

type HeaderMap = Record<string, string | string[] | undefined>;

export type PublicRequest = {
  status: number;
  headers: HeaderMap;
  body: Buffer;
};

export type FetchDeps = {
  resolve: ResolveFn;
  request: (target: URL, address: string, accept: string, timeoutMs: number, maxBytes: number) => Promise<PublicRequest>;
};

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function header(headers: HeaderMap, name: string): string {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function requestPinned(target: URL, address: string, accept: string, timeoutMs: number, maxBytes: number): Promise<PublicRequest> {
  const lib = target.protocol === "https:" ? https : http;
  const port = target.port ? Number(target.port) : target.protocol === "https:" ? 443 : 80;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        host: address,
        servername: target.hostname,
        port,
        method: "GET",
        path: `${target.pathname}${target.search}`,
        headers: {
          Host: target.host,
          Accept: accept,
          "Accept-Encoding": "identity",
          "User-Agent": "SweetSuccessBadge/1.0",
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > maxBytes) {
            req.destroy();
            reject(new Error("size"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) });
        });
        res.on("error", reject);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
    req.on("error", reject);
    req.end();
  });
}

const defaultDeps: FetchDeps = { resolve: defaultResolve, request: requestPinned };

/** Fetch one public http(s) document. Redirects are checked again, and the socket uses the resolved address. */
export async function fetchPublic(
  rawUrl: string,
  options: { maxBytes: number; timeoutMs: number; accept: string; deps?: FetchDeps },
): Promise<PublicResponse> {
  const deps = options.deps ?? defaultDeps;
  let current = rawUrl;
  const seen = new Set<string>();
  for (let hop = 0; hop < 4; hop += 1) {
    const checked = await checkPublicUrl(current, deps.resolve);
    if (seen.has(checked.url.href)) throw new Error("redirect");
    seen.add(checked.url.href);
    const response = await deps.request(checked.url, checked.address, options.accept, options.timeoutMs, options.maxBytes);
    if (REDIRECTS.has(response.status)) {
      const location = header(response.headers, "location");
      if (!location) throw new Error("redirect");
      current = new URL(location, checked.url).href;
      continue;
    }
    if (response.status !== 200) throw new Error("status");
    return {
      finalUrl: checked.url.href,
      contentType: header(response.headers, "content-type"),
      body: response.body,
    };
  }
  throw new Error("redirect");
}

export { PublicUrlError };
