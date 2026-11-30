import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
  "169.254.169.254",
  "100.100.100.200",
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ip: string, base: string, maskBits: number): boolean {
  const ipNum = ipv4ToInt(ip);
  const baseNum = ipv4ToInt(base);
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipNum & mask) === (baseNum & mask);
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice("::ffff:".length);
    if (net.isIPv4(mapped)) return isBlockedIpAddress(mapped);
  }

  if (net.isIPv4(ip)) {
    return (
      inCidr4(ip, "0.0.0.0", 8) ||
      inCidr4(ip, "10.0.0.0", 8) ||
      inCidr4(ip, "100.64.0.0", 10) ||
      inCidr4(ip, "127.0.0.0", 8) ||
      inCidr4(ip, "169.254.0.0", 16) ||
      inCidr4(ip, "172.16.0.0", 12) ||
      inCidr4(ip, "192.0.0.0", 24) ||
      inCidr4(ip, "192.0.2.0", 24) ||
      inCidr4(ip, "192.168.0.0", 16) ||
      inCidr4(ip, "198.18.0.0", 15) ||
      inCidr4(ip, "198.51.100.0", 24) ||
      inCidr4(ip, "203.0.113.0", 24) ||
      inCidr4(ip, "224.0.0.0", 4) ||
      inCidr4(ip, "240.0.0.0", 4)
    );
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.split("%")[0];
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // Unique local fc00::/7
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // Link-local fe80::/10
    }
    if (normalized.startsWith("ff")) return true; // Multicast
    return false;
  }

  return true;
}

export async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid endpoint URL format.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Protocol '${parsed.protocol}' is blocked. Only HTTP/HTTPS endpoints are allowed.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not permitted. Configure authentication in headers instead.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw new Error(`Destination host '${hostname}' is blocked by ARC SSRF policy.`);
  }

  // If literal IP, validate immediately
  if (net.isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new Error(`Private or reserved IP '${hostname}' is blocked by ARC SSRF policy.`);
    }
    return parsed;
  }

  // Resolve DNS and inspect all returned addresses
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve hostname '${hostname}'.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`Hostname '${hostname}' returned no DNS records.`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error(
        `Destination '${hostname}' resolved to restricted IP '${record.address}' and was blocked by SSRF protection.`
      );
    }
  }

  return parsed;
}

export interface SafeFetchOptions {
  method: "GET" | "POST" | "PUT";
  headers: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export interface SafeFetchResult {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
  latencyMs: number;
  finalUrl: string;
}

export async function safeExternalFetch(
  rawUrl: string,
  options: SafeFetchOptions
): Promise<SafeFetchResult> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 15000, 1000), 30000);
  const maxBytes = Math.min(options.maxResponseBytes ?? 1024 * 1024, 2 * 1024 * 1024);

  let currentUrl = await validateSafeExternalUrl(rawUrl);
  const start = Date.now();
  const maxRedirects = 3;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(currentUrl.toString(), {
        method: hop === 0 ? options.method : "GET",
        headers: options.headers,
        body: hop === 0 && options.method !== "GET" ? options.body : undefined,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const message = err instanceof Error && err.name === "AbortError"
        ? `External endpoint timed out after ${timeoutMs}ms.`
        : `External request failed: ${err instanceof Error ? err.message : "Network error"}`;
      throw new Error(message);
    } finally {
      clearTimeout(timer);
    }

    // Revalidate redirects manually to prevent DNS/redirect SSRF bypasses
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error(`Redirect (${res.status}) missing Location header.`);
      }
      if (hop === maxRedirects) {
        throw new Error("Exceeded maximum allowed redirects (3).");
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await validateSafeExternalUrl(nextUrl);
      continue;
    }

    // Stream and enforce response size cap
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel();
            throw new Error(`External response exceeded maximum allowed size (${maxBytes} bytes).`);
          }
          chunks.push(value);
        }
      }
    }

    const bodyText = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
    const responseHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      responseHeaders[k] = v;
    });

    return {
      status: res.status,
      headers: responseHeaders,
      bodyText,
      latencyMs: Date.now() - start,
      finalUrl: currentUrl.toString(),
    };
  }

  throw new Error("External request failed after redirect handling.");
}
