import { sleep } from "@/lib/utils/time";
import type { DomainResponse, ScreenshotResponse } from "@/types/api";
import type { DomainInfo } from "@/types/domain";
import type { VtUrlReport } from "@/types/external/vt";

// Browser-side calls to the /api/external/* routes used by the upload page.

const MAX_POLLS = 10;

const postJson = (path: string, body: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

// Starts a VirusTotal analysis for the URL and polls until the report is ready.
// Throws an Error whose message is safe to show to the person.
export async function fetchVirusTotalReport(url: string): Promise<VtUrlReport> {
  let res = await postJson("/api/external/virus-total", { url });
  let analysisId: string | null = null;

  for (let polls = 0; polls <= MAX_POLLS; polls++) {
    const data = await res.json().catch(() => null);

    if (res.status === 429 && analysisId) {
      // Quota hit mid-poll: wait as told, then ask again. The Vercel WAF's 429 error
      // doesn't contain retryAfterSeconds, so default to a minute.
      await sleep((data?.error?.retryAfterSeconds ?? 60) * 1000);
    } else if (res.status === 429) {
      throw new Error(data?.error?.message ?? "Too many requests right now. Try again in a minute.");
    } else if (!res.ok) {
      throw new Error(data?.error?.message ?? `HTTP ${res.status}`);
    } else if (data.status === "completed") {
      return data.report as VtUrlReport;
    } else {
      analysisId = data.analysisId;
      await sleep((data.pollAfterSeconds ?? 15) * 1000);
    }

    res = await fetch(`/api/external/virus-total?analysisId=${encodeURIComponent(analysisId!)}`);
  }

  throw new Error("VirusTotal is taking longer than expected. Try again in a minute.");
}

// The screenshot is a nice-to-have, so failures resolve to null instead of throwing.
export async function fetchScreenshotUrl(url: string): Promise<string | null> {
  try {
    const res = await postJson("/api/external/site-shot", { url });
    if (!res.ok) return null;
    const data = (await res.json()) as ScreenshotResponse;
    return data.screenshot.url;
  } catch {
    return null;
  }
}

// Same for the domain registration lookup.
export async function fetchDomainInfo(url: string): Promise<DomainInfo | null> {
  try {
    const res = await postJson("/api/external/rdap", { url });
    if (!res.ok) return null;
    const data = (await res.json()) as DomainResponse;
    return data.domain;
  } catch {
    return null;
  }
}
