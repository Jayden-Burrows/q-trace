"use client";

import { useId, useState } from "react";
import { ChevronDownIcon } from "@/components/icons";
import VerdictBadge from "@/components/VerdictBadge";
import { formatEST } from "@/lib/report";
import type { ScanSummary } from "@/types/api";
import type { Verdict } from "@/types/domain";
import { PANEL } from "./panel";
import ScanDetails from "./ScanDetails";

// Full class names on purpose: Tailwind only generates classes it can find as whole
// strings, so something like `bg-${color}` would silently produce no CSS.
const DOT: Record<Verdict, string> = {
    malicious: "bg-alarm",
    suspicious: "bg-warn",
    harmless: "bg-lime",
    undetected: "bg-quiet",
};

function TimelineItem({ scan, latest }: { scan: ScanSummary; latest: boolean }) {
    const [open, setOpen] = useState(false);
    const uid = useId();

    return (
        <li className="relative pb-5 ps-8 last:pb-0">
            {/* The dot sits on the line: the line is the list's 2px start border. */}
            <span
                aria-hidden="true"
                className={`absolute -start-[10px] top-5 size-[18px] rounded-full border-[3px] border-surface ring-2 ring-ink ${DOT[scan.verdict]}`}
            />

            <div className="rounded-2xl border border-line bg-surface">
                <button
                    id={`${uid}-button`}
                    type="button"
                    aria-expanded={open}
                    aria-controls={`${uid}-panel`}
                    onClick={() => setOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-quiet-wash/60"
                >
                    <span className="flex flex-col items-start gap-2">
                        <span className="flex flex-wrap items-center gap-2">
                            <VerdictBadge verdict={scan.verdict} threatType={scan.threatType} />
                            {latest && <span className="text-sm font-bold text-muted">Latest</span>}
                        </span>
                        <time dateTime={scan.vtAnalysisAt} className="text-muted">
                            {formatEST(new Date(scan.vtAnalysisAt))}
                        </time>
                    </span>
                    <ChevronDownIcon
                        className={`size-5 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                    />
                </button>

                {open && (
                    <div
                        id={`${uid}-panel`}
                        role="region"
                        aria-labelledby={`${uid}-button`}
                        className="border-t border-line p-5"
                    >
                        <ScanDetails scan={scan} />
                    </div>
                )}
            </div>
        </li>
    );
}

// Newest first. Each entry expands to that scan's counts and flagged engines.
export default function Timeline({ scans }: { scans: ScanSummary[] }) {
    return (
        <section className={`${PANEL} mt-5`}>
            <h2 className="font-serif text-2xl">Timeline</h2>
            <ol className="ms-3 mt-6 border-s-2 border-line">
                {scans.map((scan, i) => (
                    <TimelineItem key={scan.vtAnalysisAt} scan={scan} latest={i === 0} />
                ))}
            </ol>
            {scans.length === 1 && <p className="mt-4 text-muted">Only one scan so far. Rescan to start a history.</p>}
        </section>
    );
}
