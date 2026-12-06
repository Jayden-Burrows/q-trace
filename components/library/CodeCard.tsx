import Link from "next/link";

import VerdictBadge from "@/components/ui/VerdictBadge";
import { formatDay } from "@/lib/utils/time";
import type { QrCodeCard } from "@/types/domain";
import QrThumb from "./QrThumb";

// Hostname only: the public API never returns the full URL.
export default function CodeCard({ code }: { code: QrCodeCard }) {
  const path = `/qr-code/${code.id}`;
  return (
    <Link
      href={path}
      className="block rounded-3xl border border-line bg-surface p-4 transition duration-200 hover:border-ink motion-safe:hover:-translate-y-0.5"
    >
      <QrThumb path={path} />
      <p className="mb-2 mt-3 truncate font-bold" title={code.hostname}>
        {code.hostname}
      </p>
      {code.latestVerdict && <VerdictBadge verdict={code.latestVerdict} threatType={code.latestThreatType} />}
      <p className="mt-2 text-muted">Checked {formatDay(code.lastCheckedAt)}</p>
    </Link>
  );
}
