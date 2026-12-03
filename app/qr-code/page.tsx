"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import PageShell from "@/components/PageShell";
import ChipGroup from "@/components/library/ChipGroup";
import CodeCard from "@/components/library/CodeCard";
import Pagination from "@/components/library/Pagination";
import type { Paginated } from "@/types/api";
import type { QrCodeCard, ThreatType, Verdict } from "@/types/domain";

const PAGE_SIZE = 12;
const PANEL = "rounded-3xl border border-line bg-surface";
const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4";

const VERDICTS: Verdict[] = ["malicious", "suspicious", "harmless", "undetected"];
const THREATS: ThreatType[] = ["phishing", "malware", "spam", "other"];
const toOptions = (values: string[]) => values.map((v) => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

// Unknown values are ignored so a mistyped link shows the full library instead of an API error.
function pick<T extends string>(raw: string | null, allowed: readonly T[]): T | null {
    return allowed.find((v) => v === raw) ?? null;
}

type Result = { key: string; data: Paginated<QrCodeCard> | null };

function Library() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const verdict = pick(searchParams.get("verdict"), VERDICTS);
    const threatType = pick(searchParams.get("threatType"), THREATS);
    const page = Math.max(1, Math.floor(Number(searchParams.get("page"))) || 1);

    const [reloads, setReloads] = useState(0);
    const [result, setResult] = useState<Result | null>(null);

    const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (verdict) query.set("verdict", verdict);
    if (threatType) query.set("threatType", threatType);
    const key = `${query}|${reloads}`;

    useEffect(() => {
        const controller = new AbortController();
        fetch(`/api/qr-code?${query}`, { signal: controller.signal })
            .then(async (res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                setResult({ key, data: (await res.json()) as Paginated<QrCodeCard> });
            })
            .catch((e) => {
                if (e.name !== "AbortError") setResult({ key, data: null });
            });
        return () => controller.abort();
        // key already contains query
    }, [key]);

    // Until the answer for the current filters arrives, keep showing the previous page but dimmed.
    const loading = result?.key !== key;
    const failed = !loading && result?.data === null;
    const data = failed ? null : (result?.data ?? null);
    const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    function update(changes: Record<string, string | null>) {
        const next = new URLSearchParams(searchParams.toString());
        for (const [name, value] of Object.entries(changes)) {
            if (value === null) next.delete(name);
            else next.set(name, value);
        }
        const qs = next.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }

    // Changing a filter always goes back to page 1.
    const setFilter = (name: "verdict" | "threatType") => (value: string | null) => update({ [name]: value, page: null });

    return (
        <PageShell>
            <h1 className="mb-5 mt-6 font-serif text-4xl sm:text-6xl">Library</h1>

            <section aria-label="Filters" className={`${PANEL} mb-5 flex flex-col gap-3 p-4 sm:p-5`}>
                <ChipGroup
                    label="Verdict"
                    allLabel="All"
                    options={toOptions(VERDICTS)}
                    selected={verdict}
                    onSelect={setFilter("verdict")}
                />
                <ChipGroup
                    label="Threat type"
                    allLabel="Any"
                    options={toOptions(THREATS)}
                    selected={threatType}
                    onSelect={setFilter("threatType")}
                />
                <p aria-live="polite" className="text-muted">
                    {data ? `${data.total} ${data.total === 1 ? "code" : "codes"}` : "\u00a0"}
                </p>
            </section>

            {failed && (
                <div role="alert" className={`${PANEL} flex flex-wrap items-center justify-between gap-3 border-alarm-line bg-alarm-wash p-5 text-alarm-ink`}>
                    <p>Couldn&rsquo;t load the library.</p>
                    <button
                        type="button"
                        onClick={() => setReloads((n) => n + 1)}
                        className="min-h-[44px] rounded-full bg-ink px-6 font-bold text-lime"
                    >
                        Try again
                    </button>
                </div>
            )}

            {!failed && !data && (
                <div className={GRID} aria-busy="true" aria-label="Loading">
                    {Array.from({ length: PAGE_SIZE }, (_, i) => (
                        <div key={i} className="h-64 animate-pulse rounded-3xl bg-ink/10" />
                    ))}
                </div>
            )}

            {data && data.items.length === 0 && (
                <div className={`${PANEL} p-6 sm:p-7`}>
                    <h2 className="font-serif text-2xl">No codes match these filters</h2>
                    <button
                        type="button"
                        onClick={() => router.push(pathname, { scroll: false })}
                        className="mt-4 min-h-[44px] rounded-full border-2 border-ink bg-surface px-6 font-bold"
                    >
                        Clear filters
                    </button>
                </div>
            )}

            {data && data.items.length > 0 && (
                <div aria-busy={loading} className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
                    <ul className={GRID}>
                        {data.items.map((code) => (
                            <li key={code.id}>
                                <CodeCard code={code} />
                            </li>
                        ))}
                    </ul>
                    <Pagination page={data.page} totalPages={totalPages} onPageChange={(p) => update({ page: p === 1 ? null : String(p) })} />
                </div>
            )}
        </PageShell>
    );
}

// useSearchParams needs a Suspense component.
export default function LibraryPage() {
    return (
        <Suspense
            fallback={
                <PageShell>
                    <h1 className="mb-5 mt-6 font-serif text-4xl sm:text-6xl">Library</h1>
                </PageShell>
            }
        >
            <Library />
        </Suspense>
    );
}
