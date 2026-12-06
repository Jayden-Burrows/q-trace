"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { PANEL } from "@/components/detail/panel";
import ScanDetails from "@/components/detail/ScanDetails";
import Timeline from "@/components/detail/Timeline";
import PageShell from "@/components/PageShell";
import VerdictBadge from "@/components/VerdictBadge";
import { RESCAN_COOLDOWN_SECONDS, RescanError, runRescan } from "@/lib/rescan";
import type { CodeDetailResponse, ScanSummary } from "@/types/api";
import type { Verdict } from "@/types/domain";

type LoadState =
    | { kind: "loading" }
    | { kind: "ready"; data: CodeDetailResponse }
    | { kind: "not-found" }
    | { kind: "error" };

type RescanState =
    | { kind: "idle" }
    | { kind: "working"; waiting: boolean } // waiting: VirusTotal accepted it and we are polling
    | { kind: "error"; message: string };

async function fetchDetail(id: string, signal: AbortSignal): Promise<LoadState> {
    const res = await fetch(`/api/qr-code/${id}`, { signal });
    if (res.status === 404) return { kind: "not-found" };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { kind: "ready", data: (await res.json()) as CodeDetailResponse };
}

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

function ScanPanel({ scan }: { scan: ScanSummary }) {
    return (
        <article className={PANEL}>
            <h2 className="mb-4 font-serif text-2xl">Latest scan</h2>
            <ScanDetails scan={scan} />
        </article>
    );
}

function RescanControl({
    state,
    coolingDownUntil,
    onRescan,
}: {
    state: RescanState;
    coolingDownUntil: number | null; // null when a rescan is allowed
    onRescan: () => void;
}) {
    const working = state.kind === "working";

    let message: ReactNode = null;
    if (state.kind === "working") {
        message = state.waiting ? "Waiting for VirusTotal. This usually takes under a minute." : "Starting the scan…";
    } else if (state.kind === "error") {
        message = <span className="font-bold text-alarm-ink">{state.message}</span>;
    } else if (coolingDownUntil !== null) {
        const time = new Date(coolingDownUntil).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        message = `Scanned recently. You can rescan after ${time}.`;
    }

    return (
        <div className="flex flex-col items-start gap-2 sm:items-end">
            <button
                type="button"
                onClick={onRescan}
                disabled={working || coolingDownUntil !== null}
                aria-busy={working}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-6 font-bold text-lime transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
                {working && (
                    <span
                        aria-hidden="true"
                        className="size-4 rounded-full border-2 border-lime/30 border-t-lime motion-safe:animate-spin"
                    />
                )}
                {working ? "Rescanning…" : "Rescan"}
            </button>
            <p role="status" className="min-h-5 max-w-xs text-sm text-muted sm:text-right">
                {message}
            </p>
        </div>
    );
}

function CodeDetail({ id }: { id: string }) {
    const [state, setState] = useState<LoadState>({ kind: "loading" });
    const [rescanState, setRescanState] = useState<RescanState>({ kind: "idle" });
    const [expiredFor, setExpiredFor] = useState<number | null>(null);
    const rescanAbort = useRef<AbortController | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        fetchDetail(id, controller.signal)
            .then(setState)
            .catch((e) => {
                if (e.name !== "AbortError") setState({ kind: "error" });
            });
        return () => controller.abort();
    }, [id]);

    // Stop polling if the person leaves the page.
    useEffect(() => () => rescanAbort.current?.abort(), []);

    // The server refuses a rescan for a while after a scan. Mirror that here so the button
    // is disabled instead of failing. cooldownEnd comes from the data, and a timer marks
    // that moment as passed.
    const latest = state.kind === "ready" ? state.data.scans[0] : null;
    const cooldownEnd = latest ? Date.parse(latest.vtAnalysisAt) + RESCAN_COOLDOWN_SECONDS * 1000 : null;
    useEffect(() => {
        if (cooldownEnd === null) return;
        const timer = setTimeout(() => setExpiredFor(cooldownEnd), Math.max(0, cooldownEnd - Date.now()));
        return () => clearTimeout(timer);
    }, [cooldownEnd]);
    const coolingDownUntil = cooldownEnd !== null && expiredFor !== cooldownEnd ? cooldownEnd : null;

    async function rescan() {
        rescanAbort.current?.abort();
        const controller = new AbortController();
        rescanAbort.current = controller;
        setRescanState({ kind: "working", waiting: false });

        try {
            await runRescan(id, controller.signal, () => setRescanState({ kind: "working", waiting: true }));
        } catch (e) {
            if (controller.signal.aborted) return;
            const message = e instanceof RescanError ? e.message : "The rescan failed. Try again in a moment.";
            setRescanState({ kind: "error", message });
            return;
        }

        try {
            const next = await fetchDetail(id, controller.signal);
            if (next.kind === "ready") setState(next);
            setRescanState({ kind: "idle" });
        } catch {
            if (controller.signal.aborted) return;
            setRescanState({ kind: "error", message: "The new scan finished, but the page couldn't reload. Refresh to see it." });
        }
    }

    if (state.kind === "ready") {
        const { qrCode, scans, screenshot } = state.data;
        const newest = scans[0];
        return (
            <Shell verdict={newest.verdict}>
                <header className="mb-6 mt-3 flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                        <h1 className="min-w-0 break-words font-serif text-4xl sm:text-6xl">{qrCode.hostname}</h1>
                        <VerdictBadge verdict={newest.verdict} threatType={newest.threatType} />
                    </div>
                    <RescanControl state={rescanState} coolingDownUntil={coolingDownUntil} onRescan={rescan} />
                </header>

                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <ScreenshotPanel hostname={qrCode.hostname} screenshot={screenshot} />
                    <ScanPanel scan={newest} />
                </div>

                <Timeline scans={scans} />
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
