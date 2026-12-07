"use client";

import { useRef, useState } from "react";
import PageShell from "@/components/layout/PageShell";
import ResultsDashboard from "@/components/upload/ResultsDashboard";
import SingleFileDropzone from "@/components/upload/FileUpload";
import { EmptyState, ErrorPanel, ResultsSkeleton } from "@/components/upload/StatusPanels";
import { fetchDomainInfo, fetchScreenshotUrl, fetchVirusTotalReport } from "@/lib/client/api";
import { decodeQrCode } from "@/lib/client/decode-qr";
import { getVerdict } from "@/lib/report";
import { normalizeQrUrl } from "@/lib/utils/url";
import type { DomainInfo } from "@/types/domain";
import type { VtUrlReport } from "@/types/external/vt";

export default function UploadPage() {
  const [report, setReport] = useState<VtUrlReport | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [screenshotPending, setScreenshotPending] = useState(false);
  const [domainInfo, setDomainInfo] = useState<DomainInfo | null>(null);

  // Incremented on every new upload or clear so a slow screenshot/RDAP response from an
  // earlier upload can't overwrite the current one.
  const runRef = useRef(0);

  const verdict = report ? getVerdict(report.data.attributes.last_analysis_stats) : null;

  function clearResults() {
    setError(null);
    setReport(null);
    setScreenshot(null);
    setScreenshotPending(false);
    setDomainInfo(null);
  }

  async function handleFile(file: File | null) {
    const run = ++runRef.current;
    clearResults();

    if (!file) {
      setFileName(null);
      return;
    }

    setFileName(file.name);
    setLoading(true);
    try {
      const text = await decodeQrCode(file);
      if (text === null) {
        setError(
          "Couldn't find a QR code in that image. If it's a photo, move closer so the code fills about a third of the frame, hold steady, and avoid glare.",
        );
        return;
      }

      const url = normalizeQrUrl(text);
      if (!url) {
        setError("That QR code does not contain a valid URL.");
        return;
      }

      // The screenshot and domain lookup are slower and optional: they fill in when ready.
      setScreenshotPending(true);
      fetchScreenshotUrl(url).then((shot) => {
        if (runRef.current !== run) return;
        setScreenshot(shot);
        setScreenshotPending(false);
      });
      fetchDomainInfo(url).then((info) => {
        if (runRef.current === run) setDomainInfo(info);
      });

      setReport(await fetchVirusTotalReport(url));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    runRef.current++;
    clearResults();
    setFileName(null);
    setResetKey((key) => key + 1);
  }

  return (
    <PageShell verdict={verdict}>
      <h1 className="mb-3 mt-6 font-serif text-4xl sm:text-6xl">Upload</h1>
      <p className="mb-6 max-w-2xl text-muted">
        Upload a QR image or take a photo to see where it leads before you scan it. The code is decoded in
        your browser. Only the link is sent out: to VirusTotal&apos;s security engines, to Site-Shot for a
        screenshot of the page, and its domain to a public RDAP registry lookup.
      </p>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.2fr]">
        <SingleFileDropzone key={resetKey} onFileSelect={handleFile} disabled={loading} />

        <section aria-label="Results" aria-live="polite" aria-busy={loading} className="min-w-0">
          {loading ? (
            <ResultsSkeleton />
          ) : error ? (
            <ErrorPanel message={error} />
          ) : report ? (
            <ResultsDashboard
              report={report}
              fileName={fileName}
              screenshot={screenshot}
              screenshotPending={screenshotPending}
              rdapInfo={domainInfo}
              onClear={handleClear}
            />
          ) : (
            <EmptyState />
          )}
        </section>
      </div>
    </PageShell>
  );
}
