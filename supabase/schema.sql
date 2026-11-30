-- q-trace schema. Run in the Supabase SQL editor (safe to re-run).
--
-- Mirrors types/domain.ts:
--   domains      -> DomainInfo
--   qr_codes     -> QrCode (identity only; derived fields live in qr_code_summary)
--   scans        -> Report (one completed VirusTotal analysis of one QR code;
--                   flagged engines are stored inline in flagged_engines)
--   screenshots  -> Site-Shot captures (files live in Storage; this holds the path)
--
-- One-time cleanup if an older version of this schema is already installed
-- (the old scans table has columns this file no longer creates). Uncomment, run once:
-- drop view if exists public.qr_code_summary;
-- drop view if exists daily_scan_stats;
-- drop view if exists threat_type_counts;
-- drop table if exists public.scan_engine_results;
-- drop table if exists public.scans cascade;
-- drop table if exists qr_codes cascade;
-- drop table if exists domains;
-- drop table if exists screenshots;

-- ---------------------------------------------------------------- domains
-- A cache of RDAP lookups, keyed by registrable domain. One row serves every
-- QR code and scan on that domain. Rows may be missing (lookup failed or not yet
-- made), so nothing has a foreign key to this table.
create table if not exists public.domains (
    name          text primary key check (name = lower(name)),
    rdap_found    boolean not null,
    registrar     text,
    abuse_email   text,
    registered_at timestamptz,
    expires_at    timestamptz,
    changed_at    timestamptz,
    nameservers   text[] not null default '{}',
    fetched_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- qr_codes
-- Identity only: the id is the SHA-256 (hex) of the normalized URL (url.href).
create table if not exists public.qr_codes (
    id                 char(64) primary key check (id ~ '^[0-9a-f]{64}$'),
    url                text not null unique check (char_length(url) <= 2048),
    hostname           text not null,
    registrable_domain text,            -- null for IP-address hosts; joins loosely to domains.name
    first_seen_at      timestamptz not null default now()
);
create index if not exists qr_codes_registrable_domain_idx on public.qr_codes (registrable_domain);

-- ---------------------------------------------------------------- scans
-- Rows are only written once a VirusTotal analysis has completed, by the server
-- (never from client data). verdict and threat_type are computed by getVerdict()
-- and getThreatType() in lib/report.ts before the insert.
create table if not exists public.scans (
    id                  bigint generated always as identity primary key,
    qr_code_id          char(64) not null references public.qr_codes (id) on delete cascade,
    verdict             text not null check (verdict in ('harmless', 'undetected', 'suspicious', 'malicious')),
    threat_type         text not null check (threat_type in ('none', 'phishing', 'malware', 'spam', 'other')),
    created_at          timestamptz not null default now(),   -- when we stored the row
    vt_analysis_at      timestamptz not null,                 -- when VirusTotal analyzed it (always set by the server)
    final_url           text not null,                        -- after redirects; equals the QR url when there were none

    -- VirusTotal engine tallies
    malicious           integer not null default 0 check (malicious  >= 0),
    suspicious          integer not null default 0 check (suspicious >= 0),
    harmless            integer not null default 0 check (harmless   >= 0),
    undetected          integer not null default 0 check (undetected >= 0),
    timeout             integer not null default 0 check (timeout    >= 0),

    -- Malicious and suspicious engines only, e.g.
    --   [{"name": "Kaspersky", "category": "malicious", "result": "phishing"}]
    flagged_engines     jsonb not null default '[]'::jsonb check (jsonb_typeof(flagged_engines) = 'array'),

    -- Page details VirusTotal captured. Untrusted text: render as plain text only.
    page_title          text check (char_length(page_title) <= 200),
    page_description    text check (char_length(page_description) <= 500),

    -- the same VT analysis can't be stored twice for one QR code
    unique (qr_code_id, vt_analysis_at)
);
create index if not exists scans_verdict_created_idx on public.scans (verdict, created_at desc);
create index if not exists scans_created_idx         on public.scans (created_at desc);

-- ---------------------------------------------------------------- screenshots
-- The image is in Storage (bucket "screenshots"); this row stores only its path.
-- Build the public URL when reading, so a project URL change can't break old rows.
create table if not exists public.screenshots (
    id           bigint generated always as identity primary key,
    qr_code_id   char(64) not null references public.qr_codes (id) on delete cascade,
    storage_path text not null unique,
    format       text not null check (format in ('png', 'jpeg', 'webp')),
    width        integer not null check (width  > 0),
    height       integer not null check (height > 0),
    size_bytes   integer not null check (size_bytes > 0),
    captured_at  timestamptz not null default now()
);
create index if not exists screenshots_qr_code_captured_idx on public.screenshots (qr_code_id, captured_at desc);

-- ---------------------------------------------------------------- derived data
-- Counts and "latest" values are computed here instead of being stored on qr_codes,
-- so they can never drift out of sync with scans. This view backs QrCodeCard in types/domain.ts.
-- It deliberately has no url column: the full URL can hold tokens and session data, and this
-- view feeds the public /api/qr-code routes. The URL stays in qr_codes (server-only).
-- "Latest" means the most recent VirusTotal analysis (vt_analysis_at), not the most
-- recent write, so storing an old cached VT report never looks like a fresh check.
-- A view can't have columns removed by "create or replace", so drop it first.
drop view if exists public.qr_code_summary;
create view public.qr_code_summary with (security_invoker = true) as
select
    q.id,
    q.hostname,
    q.registrable_domain,
    q.first_seen_at,
    coalesce(agg.scan_count, 0)  as scan_count,
    latest.verdict               as latest_verdict,
    latest.threat_type           as latest_threat_type,
    latest.vt_analysis_at        as last_checked_at
from public.qr_codes q
left join lateral (
    select count(*)::int as scan_count
    from public.scans s
    where s.qr_code_id = q.id
) agg on true
left join lateral (
    select s.verdict, s.threat_type, s.vt_analysis_at
    from public.scans s
    where s.qr_code_id = q.id
    order by s.vt_analysis_at desc
    limit 1
) latest on true;


-- Chart data for /api/qr-code/stats. Plain views, so they can't drift out of sync either.
-- Scans per day (UTC), counting a scan as flagged when its verdict is malicious or suspicious.
drop view if exists public.daily_scan_stats;
create view public.daily_scan_stats with (security_invoker = true) as
select
    date_trunc('day', vt_analysis_at)::date                                   as day,
    count(*)::int                                                              as scans,
    (count(*) filter (where verdict in ('malicious', 'suspicious')))::int      as flagged
from public.scans
group by 1;

-- Threat types across QR codes, using each code's latest scan. "none" is left out
-- because the chart is about what flagged links were up to.
drop view if exists public.threat_type_counts;
create view public.threat_type_counts with (security_invoker = true) as
select latest.threat_type, count(*)::int as count
from (
    select distinct on (qr_code_id) threat_type
    from public.scans
    order by qr_code_id, vt_analysis_at desc
) latest
where latest.threat_type <> 'none'
group by 1;

-- ---------------------------------------------------------------- security
-- RLS on, with no policies: the browser (anon/publishable key) can read and write
-- nothing. All access goes through the Next.js routes using the secret key, which
-- bypasses RLS. QR URLs can contain private tokens, so don't add public read
-- policies unless the data is meant to be public.
alter table public.domains      enable row level security;
alter table public.qr_codes     enable row level security;
alter table public.scans        enable row level security;
alter table public.screenshots  enable row level security;

-- The views are read through the Next.js routes with the secret key (role service_role), which
-- keeps its access. Taking them away from the browser's roles is a second lock on top of RLS.
revoke all on public.qr_code_summary   from anon, authenticated;
revoke all on public.daily_scan_stats  from anon, authenticated;
revoke all on public.threat_type_counts from anon, authenticated;

-- ---------------------------------------------------------------- storage
-- Public bucket: anyone with an object's URL can view it, but nobody can list or
-- write without the secret key (no storage.objects policies are defined).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
