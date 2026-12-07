"use client";

import { useMemo, useState } from "react";
import Image from "next/image";

import { toReportView } from "@/lib/report";
import type { DomainInfo } from "@/types/domain";
import type { VtUrlReport } from "@/types/external/vt";
import EngineTable from "./EngineTable";
import ReportPanel from "./ReportPanel";
import VerdictCard from "./VerdictCard";

type ResultsDashboardProps = {
  report: VtUrlReport;
  fileName: string | null;
  screenshot: string | null;
  screenshotPending: boolean;
  rdapInfo: DomainInfo | null;
  onClear: () => void;
};

export default function ResultsDashboard({
  report,
  fileName,
  screenshot,
  screenshotPending,
  rdapInfo,
  onClear,
}: ResultsDashboardProps) {
  const view = useMemo(() => toReportView(report), [report]);
  const isHarmful = view.verdict === "malicious" || view.verdict === "suspicious";
  const [isImageBlurred, setIsImageBlurred] = useState<boolean>(true);

  return (
    <div>
      <VerdictCard view={view} fileName={fileName} />
      {screenshotPending && !screenshot && (
        <div className="mt-6 aspect-[4/3] w-full animate-pulse rounded-lg bg-ink/10" aria-hidden="true" />
      )}
      {screenshot ? (
        <div className="flex flex-col items-center gap-[1rem]">
          <div className="relative mt-6 w-full">
            <Image
              src={screenshot}
              alt={`Screenshot of ${view.hostname}`}
              width={1024}
              height={768}
              unoptimized
              className={
                "h-auto w-full rounded-lg" + (isImageBlurred ? " blur-md" : "")
              }
            />

            {isImageBlurred && (
              <button
                type="button"
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full text-lime bg-ink p-[0.5rem]"
                onClick={() => setIsImageBlurred(false)}
              >
                Reveal screenshot
              </button>
            )}
          </div>

          {!isImageBlurred && (
            <button
              type="button"
              className="rounded-full text-lime bg-ink p-[0.5rem]"
              onClick={() => setIsImageBlurred(true)}
            >
              Hide screenshot
            </button>
          )}
        </div>
      ) : (
        <div className="text-canvas mt-6 aspect-[4/3] w-full rounded-lg bg-ink/10">
          <p>Screenshot Unavailable</p>
        </div>
      )}
      <EngineTable engines={view.engines} onClear={onClear} />
      {isHarmful && <ReportPanel view={view} rdapInfo={rdapInfo} />}
    </div>
  );
}
