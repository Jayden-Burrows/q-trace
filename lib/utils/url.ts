import { getDomain } from "tldts";

// Checks a URL on the server, because client checks can be bypassed. Returns null for
// any unusable input.
export function parseHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.trim().length === 0 || raw.length > 2048) return null;

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  if (url.username || url.password) return null;

  url.hash = "";
  return url;
}

// Turns the text found in a QR code into a URL, or null if it isn't one. Runs in the
// browser to give quick feedback; the server checks again with parseHttpUrl.
export function normalizeQrUrl(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return null;

  // If the text doesn't start with a protocol, prepend https:// so bare URLs like
  // example.com aren't rejected by the URL constructor. "host:8080" looks like a
  // protocol but is a host and port, so it gets https:// too.
  const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^[^/\s:]+:\d+(\/|$)/.test(trimmed);

  try {
    const url = new URL(hasProtocol ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // reject hosts like "localhost"
    if (!url.hostname.includes(".")) return null;
    // fragments are never sent anywhere
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

// "login.example.co.uk" -> "example.co.uk". Null for IP addresses and unknown suffixes,
// which RDAP's domain lookup cannot answer.
export function registrableDomainOf(hostname: string): string | null {
  return getDomain(hostname)?.toLowerCase() ?? null;
}
