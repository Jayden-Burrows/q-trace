// Safe to import from both the browser and the server (no server-only imports).

// A link analyzed less than this long ago can't be rescanned yet.
export const RESCAN_COOLDOWN_SECONDS = 10 * 60;

const MAX_POLLS = 20;

export class RescanError extends Error {}

const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
        if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
        const timer = setTimeout(resolve, ms);
        signal.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
        }, { once: true });
    });

function waitText(seconds: unknown): string {
    const n = Number(seconds);
    if (!Number.isFinite(n) || n <= 0) return "shortly";
    return n < 90 ? "in about a minute" : `in about ${Math.ceil(n / 60)} minutes`;
}

// Starts a rescan of a library code and polls until the new scan is saved.
// Resolves when the scan is stored: the caller should then reload the code.
// onPending is called once VirusTotal has accepted the request.
export async function runRescan(id: string, signal: AbortSignal, onPending: () => void): Promise<void> {
    let res = await fetch(`/api/qr-code/${id}/rescan`, { method: "POST", signal });
    let analysisId: string | null = null;

    for (let polls = 0; polls <= MAX_POLLS; polls++) {
        const data = await res.json().catch(() => null);

        if (res.status === 429) {
            const retryAfter = data?.error?.retryAfterSeconds;
            if (!analysisId) {
                // Never started: cooldown or quota. The Vercel WAF's 429 has no JSON body.
                throw new RescanError(`This link was scanned recently. Try again ${waitText(retryAfter)}.`);
            }
            // Quota hit mid-poll: wait as told, then ask again.
            await sleep((retryAfter ?? 60) * 1000, signal);
        } else if (!res.ok) {
            throw new RescanError(data?.error?.message ?? `The rescan failed (HTTP ${res.status}).`);
        } else if (data?.status === "completed") {
            return;
        } else if (data?.status === "pending" && typeof data.analysisId === "string") {
            analysisId = data.analysisId;
            onPending();
            await sleep((data.pollAfterSeconds ?? 15) * 1000, signal);
        } else {
            throw new RescanError("The server sent an unexpected response.");
        }

        res = await fetch(`/api/qr-code/${id}/rescan?analysisId=${encodeURIComponent(analysisId!)}`, { signal });
    }

    throw new RescanError("VirusTotal is taking longer than expected. Try again in a minute.");
}
