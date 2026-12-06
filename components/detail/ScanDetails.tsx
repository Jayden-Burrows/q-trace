"use client";

import { useState, type ReactNode } from "react";
import type { ScanSummary } from "@/types/api";

const ENGINES_SHOWN = 5;

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-start justify-between gap-4 border-t border-line py-3">
            <span className="shrink-0 text-muted">{label}</span>
            <span className="min-w-0 break-words text-right">{children}</span>
        </div>
    );
}

// Counts, flagged engines and page details for one scan. Used for the "Latest scan"
// panel and inside each expanded timeline entry.
export default function ScanDetails({ scan }: { scan: ScanSummary }) {
    const [showAll, setShowAll] = useState(false);
    const engines = showAll ? scan.flaggedEngines : scan.flaggedEngines.slice(0, ENGINES_SHOWN);
    const hidden = scan.flaggedEngines.length - ENGINES_SHOWN;

    const counts: [string, number][] = [
        ["Malicious", scan.stats.malicious],
        ["Suspicious", scan.stats.suspicious],
        ["Harmless", scan.stats.harmless],
        ["Undetected", scan.stats.undetected],
    ];

    return (
        <>
            <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
                {counts.map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse">
                        <dt className="text-muted">{label}</dt>
                        <dd className="font-serif text-4xl">{value}</dd>
                    </div>
                ))}
            </dl>
            {scan.stats.timeout > 0 && <p className="mt-3 text-sm text-muted">{scan.stats.timeout} engines timed out.</p>}

            <h3 className="mb-1 mt-7 font-serif text-2xl">Flagged by</h3>
            {scan.flaggedEngines.length === 0 ? (
                <p className="border-t border-line py-3 text-muted">No engine flagged this link.</p>
            ) : (
                <ul>
                    {engines.map((engine) => (
                        <li key={engine.name} className="flex items-center justify-between gap-4 border-t border-line py-3">
                            <span className="font-bold">{engine.name}</span>
                            <span className="text-muted">{engine.result || engine.category}</span>
                        </li>
                    ))}
                </ul>
            )}
            {hidden > 0 && (
                <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    aria-expanded={showAll}
                    className="w-full border-t border-line py-3 text-left text-muted underline-offset-4 hover:underline"
                >
                    {showAll ? "Show fewer engines" : `and ${hidden} more engine${hidden === 1 ? "" : "s"}`}
                </button>
            )}

            {scan.redirectedTo && <Row label="Redirects to">{scan.redirectedTo}</Row>}
            {/* Title and description come from the scanned page, so they are untrusted: plain text only. */}
            <Row label="Page title (untrusted)">{scan.pageTitle ?? "none captured"}</Row>
            {scan.pageDescription && (
                <Row label="Description (untrusted)">
                    <span className="line-clamp-3">{scan.pageDescription}</span>
                </Row>
            )}
        </>
    );
}
