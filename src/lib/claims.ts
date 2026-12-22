import net from "node:net";
import { getGitHubRepositoryCoordinates } from "./github";

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_RESPONSE_BYTES = 256 * 1024;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe80")) return true;
  if (normalized.startsWith("::ffff:")) {
    return isPrivateIpv4(normalized.slice("::ffff:".length));
  }
  return false;
}

/**
 * Validates that a URL is a public HTTP(S) target, rejecting loopback,
 * link-local, private IP ranges, and embedded credentials to prevent SSRF.
 */
export function isPublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!hostname) return null;

    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal")
    ) {
      return null;
    }

    const ipVersion = net.isIP(hostname);
    if (ipVersion === 4 && isPrivateIpv4(hostname)) return null;
    if (ipVersion === 6 && isPrivateIpv6(hostname)) return null;

    return parsed;
  } catch {
    return null;
  }
}

export function canAutoApproveGitHubClaim(
  viewer: { provider?: string | null; handle?: string | null } | null | undefined,
  repoUrl: string | null,
): boolean {
  if (!viewer || viewer.provider !== "github" || !viewer.handle) {
    return false;
  }
  const coords = getGitHubRepositoryCoordinates(repoUrl);
  if (!coords) return false;
  return coords.owner.toLowerCase() === viewer.handle.toLowerCase();
}

export function buildWellKnownUrl(liveUrl: string): URL | null {
  const parsed = isPublicHttpUrl(liveUrl);
  if (!parsed) return null;
  return new URL("/.well-known/vibedrop-verify.txt", parsed.origin);
}

export function matchesWellKnownToken(body: string, token: string): boolean {
  const expectedPrefixed = `vibedrop-verify=${token}`;
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .some((line) => line === token || line === expectedPrefixed);
}

function parseMetaAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = val.trim();
  }
  return attrs;
}

export function matchesMetaTagToken(html: string, token: string): boolean {
  const metaRegex = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = parseMetaAttributes(match[0]);
    if (
      attrs.name?.toLowerCase() === "vibedrop-verification" &&
      attrs.content === token
    ) {
      return true;
    }
  }
  return false;
}

async function readBoundedText(response: Response): Promise<string> {
  if (!response.body) {
    return (await response.text()).slice(0, MAX_RESPONSE_BYTES);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let result = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_RESPONSE_BYTES) {
      result += decoder.decode(value.subarray(0, value.byteLength - (received - MAX_RESPONSE_BYTES)), {
        stream: false,
      });
      await reader.cancel().catch(() => undefined);
      break;
    }
    result += decoder.decode(value, { stream: true });
  }
  result += decoder.decode();
  return result;
}

async function fetchPublicText(initialUrl: URL): Promise<
  | { ok: true; text: string }
  | { ok: false; reason: string }
> {
  let currentUrl: URL | null = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!currentUrl) {
      return { ok: false, reason: "Target URL is not a public HTTP(S) address." };
    }

    const res = await fetch(currentUrl.toString(), {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "VibeDrop-Verification/1.0",
        Accept: "text/plain, text/html;q=0.9, */*;q=0.5",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        return { ok: false, reason: `Redirect response (${res.status}) missing Location header.` };
      }
      const nextUrl = isPublicHttpUrl(new URL(location, currentUrl).toString());
      if (!nextUrl) {
        return { ok: false, reason: "Redirect pointed to a disallowed or non-public URL." };
      }
      currentUrl = nextUrl;
      continue;
    }

    if (!res.ok) {
      return { ok: false, reason: `Verification URL returned HTTP ${res.status}.` };
    }

    const text = await readBoundedText(res);
    return { ok: true, text };
  }

  return { ok: false, reason: "Too many redirects while fetching verification URL." };
}

export async function verifyLiveUrlClaim(
  liveUrl: string,
  method: "well_known" | "meta_tag",
  token: string,
): Promise<{ verified: boolean; reason?: string }> {
  const targetUrl =
    method === "well_known"
      ? buildWellKnownUrl(liveUrl)
      : isPublicHttpUrl(liveUrl);

  if (!targetUrl) {
    return {
      verified: false,
      reason: "Live URL must be a public http:// or https:// address.",
    };
  }

  try {
    const fetched = await fetchPublicText(targetUrl);
    if (!fetched.ok) {
      return { verified: false, reason: fetched.reason };
    }

    const matched =
      method === "well_known"
        ? matchesWellKnownToken(fetched.text, token)
        : matchesMetaTagToken(fetched.text, token);

    if (!matched) {
      return {
        verified: false,
        reason:
          method === "well_known"
            ? `Token not found at ${targetUrl.toString()}.`
            : `Meta tag <meta name="vibedrop-verification" content="${token}"> not found at ${targetUrl.toString()}.`,
      };
    }

    return { verified: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error";
    return {
      verified: false,
      reason: `Could not reach ${targetUrl.toString()}: ${message}`,
    };
  }
}
