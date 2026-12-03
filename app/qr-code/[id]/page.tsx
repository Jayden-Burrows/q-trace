"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import PageShell from "@/components/PageShell";
import VerdictBadge from "@/components/VerdictBadge";
import type { CodeDetailResponse } from "@/types/api";
import type { Verdict } from "@/types/domain";

const PANEL = "rounded-3xl border border-line bg-surface p-6 sm:p-7";
const ENGINES_SHOWN = 5;

type LoadState =
    | { kind: "loading" }
    | { kind: "ready"; data: CodeDetailResponse }
    | { kind: "not-found" }
    | { kind: "error" };

function formatDay(iso: string) {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Shared chrome plus the back link.
function Shell({ verdict, children }: { verdict: Verdict | null; children: ReactNode }) {
    return (
        <PageShell verdict={verdict}>
            <Link href="/qr-code" className="inline-block font-bold underline-offset-4 hover:underline">
                Back to library
            </Link>
            {children}
        </PageShell>
    );
}

function Skeleton() {
    return (
        <div className="mt-3 animate-pulse" aria-busy="true" aria-label="Loading">
            <div className="h-14 w-72 max-w-full rounded-2xl bg-ink/10" />
            <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
                <div className={`${PANEL} h-80`} />
                <div className={`${PANEL} h-80`} />
            </div>
        </div>
    );
}

function Message({ title, children, alert }: { title: string; children: ReactNode; alert?: boolean }) {
    return (
        <section
            role={alert ? "alert" : undefined}
            className={`${PANEL} mt-6 max-w-xl ${alert ? "border-alarm-line bg-alarm-wash text-alarm-ink" : ""}`}
        >
            <h1 className="font-serif text-3xl">{title}</h1>
            <p className="mt-2">{children}</p>
        </section>
    );
}

function ScreenshotPanel({ hostname, screenshot }: { hostname: string; screenshot: CodeDetailResponse["screenshot"] }) {
    const [blurred, setBlurred] = useState(true);

    if (!screenshot) {
        return (
            <aside className={PANEL}>
                <div className="grid h-56 place-items-center rounded-xl bg-quiet-wash text-muted">Screenshot unavailable</div>
                <p className="mt-3 text-muted">No screenshot was captured for this link.</p>
            </aside>
        );
    }

    return (
        <aside className={PANEL}>
            <div className="relative overflow-hidden rounded-xl bg-quiet-wash">
                <Image
                    src={screenshot.url}
                    alt={blurred ? "" : `Screenshot of ${hostname}`}
                    width={1024}
                    height={768}
                    unoptimized
                    className={`h-auto w-full transition duration-300 ${blurred ? "scale-105 blur-md" : ""}`}
                />
                {blurred && (
                    <button
                        type="button"
                        onClick={() => setBlurred(false)}
                        className="absolute left-1/2 top-1/2 min-h-[44px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-5 font-bold text-lime"
                    >
                        Reveal screenshot
                    </button>
                )}
            </div>
            <p className="mt-3 text-muted">
                {blurred ? "Blurred by default. " : ""}Captured {formatDay(screenshot.capturedAt)}.
                {!blurred && (
                    <>
                        {" "}
                        <button type="button" onClick={() => setBlurred(true)} className="font-bold text-ink underline underline-offset-4">
                            Blur again
                        </button>
                    </>
                )}
            </p>
        </aside>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-start justify-between gap-4 border-t border-line py-3">
            <span className="shrink-0 text-muted">{label}</span>
            <span className="min-w-0 break-words text-right">{children}</span>
        </div>
    );
}

function ScanPanel({ scan }: { scan: CodeDetailResponse["scan"] }) {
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
        <article className={PANEL}>
            <h2 className="font-serif text-2xl">Latest scan</h2>

            <dl className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-4">
                {counts.map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse">
                        <dt className="text-muted">{label}</dt>
                        <dd className="font-serif text-4xl">{value}</dd>
                    </div>
                ))}
            </dl>
            {scan.stats.timeout > 0 && (
                <p className="mt-3 text-sm text-muted">{scan.stats.timeout} engines timed out.</p>
            )}

            <h2 className="mb-1 mt-7 font-serif text-2xl">Flagged by</h2>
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
        </article>
    );
}

function CodeDetail({ id }: { id: string }) {
    const [state, setState] = useState<LoadState>({ kind: "loading" });

    useEffect(() => {
        const controller = new AbortController();
        fetch(`/api/qr-code/${id}`, { signal: controller.signal })
            .then(async (res) => {
                if (res.status === 404) return setState({ kind: "not-found" });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                setState({ kind: "ready", data: (await res.json()) as CodeDetailResponse });
            })
            .catch((e) => {
                if (e.name !== "AbortError") setState({ kind: "error" });
            });
        return () => controller.abort();
    }, [id]);

    function rescan() {
        // TODO: the VirusTotal route doesn't accept sha256 ids yet. See "Rescan" in the handoff:
        // POST /api/qr-code/[id]/rescan, reading qr_codes.url on the server.
    }

    if (state.kind === "ready") {
        const { qrCode, scan, screenshot } = state.data;
        return (
            <Shell verdict={scan.verdict}>
                <header className="mb-6 mt-3 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                        <h1 className="min-w-0 break-words font-serif text-4xl sm:text-6xl">{qrCode.hostname}</h1>
                        <VerdictBadge verdict={scan.verdict} threatType={scan.threatType} />
                    </div>
                    {/* Disabled until the rescan route exists. */}
                    <button
                        type="button"
                        disabled
                        onClick={rescan}
                        title="Rescanning isn't available yet"
                        className="min-h-[44px] rounded-full bg-ink px-6 font-bold text-lime disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Rescan
                    </button>
                </header>

                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <ScreenshotPanel hostname={qrCode.hostname} screenshot={screenshot} />
                    <ScanPanel scan={scan} />
                </div>
            </Shell>
        );
    }

    return (
        <Shell verdict={null}>
            {state.kind === "loading" && <Skeleton />}
            {state.kind === "not-found" && (
                <Message title="Code not found">This QR code isn&rsquo;t in the library, or its link has changed.</Message>
            )}
            {state.kind === "error" && (
                <Message title="Something went wrong" alert>
                    Couldn&rsquo;t load information about this URL. Try again in a moment.
                </Message>
            )}
        </Shell>
    );
}

// useParams runs inside <Suspense> (cacheComponents), and key={id} resets all state when the id changes.
function CodeDetailLoader() {
    const { id } = useParams<{ id: string }>();
    return <CodeDetail key={id} id={id} />;
}

export default function CodeDetailPage() {
    return (
        <Suspense
            fallback={
                <Shell verdict={null}>
                    <Skeleton />
                </Shell>
            }
        >
            <CodeDetailLoader />
        </Suspense>
    );
}
