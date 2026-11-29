import { getDomain } from "tldts";

// Check the URL for server routes since client checks can be bypassed. Return null for 
// any unusable input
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

// "login.example.co.uk" -> "example.co.uk". Null for IP addresses and unknown suffixes,
// which RDAP's domain lookup cannot answer.
export function registrableDomainOf(hostname: string): string | null {
    return getDomain(hostname)?.toLowerCase() ?? null;
}
