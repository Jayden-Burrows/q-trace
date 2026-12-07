# Architecture

Q-trace reads a QR code from an image, checks the link it points to with VirusTotal, and keeps every
scan in a public library with a screenshot and a scan history.

## Folder map

![Folder map](folder-map.svg)

How to read it: solid arrows are imports ("uses"), red dashed arrows are `fetch` calls from the browser
to a route, green dashed arrows are server calls to outside services. `types/`, `lib/utils` and
`lib/domain.ts` are used by most folders, so their arrows are left out.

| Folder | Purpose |
|---|---|
| `app/` | Next.js routes. Pages hold page-level state and wiring only; everything reusable lives below. |
| `app/api/qr-code/` | The library's JSON API: list, statistics, one code with its scans, rescan. |
| `app/api/external/` | Routes that talk to VirusTotal, Site-Shot and RDAP on the browser's behalf (keys stay on the server). |
| `components/layout/` | Page frame: nav, animated waves, `PageShell`. |
| `components/ui/` | Small pieces used on several pages: verdict badge, icons, shared class strings. |
| `components/home/`, `library/`, `detail/`, `upload/` | Components used by exactly one page, grouped by that page. |
| `lib/client/` | Browser-only logic: API calls, QR decoding, rescan polling, clipboard, `useInView`. |
| `lib/utils/` | Pure helpers (URLs, time) usable anywhere. |
| `lib/report/` | Turns a raw VirusTotal report into a verdict, a view model and report text. |
| `lib/charts.ts`, `lib/domain.ts` | Chart.js setup; shared constants and rules (verdict lists, rescan cooldown). |
| `lib/server/` | Server only: `http.ts` (route helpers), `db/` (Supabase), `services/` (VirusTotal, Site-Shot, RDAP). |
| `types/` | `domain.ts` (the app's concepts), `api.ts` (route responses), `external/` (raw third-party shapes). |

The one rule that keeps this tidy: **`components/` and `lib/client/` never import from `lib/server/`**
(it uses secrets and Node-only code). Anything both sides need goes in `lib/utils`, `lib/report`,
`lib/domain.ts` or `types/`.

## File map

![File map](file-map.svg)

Arrows are imports. Files that most of the codebase uses (`types/*`, `ui/icons`, `ui/styles`,
`utils/time`, `utils/url`, `domain.ts`, `server/http`, `db/supabase`) show "used by N files" instead of an
arrow each.

## How the main flows work

**Upload a QR image** (`app/upload/page.tsx`)
1. `components/upload/FileUpload` gives the page a `File` (drop, choose, paste or camera).
2. `lib/client/decode-qr` reads the text out of the image in the browser (screenshots and photos, with fallbacks for hard photos); `lib/utils/url` checks it is a web link.
3. `lib/client/api` calls `/api/external/virus-total` (polling until done), plus `site-shot` and `rdap` in parallel.
4. The virus-total route saves the scan (`lib/server/db/scans`) and returns the report; `lib/report` turns it into what `components/upload/*` shows.

**Browse the library** (`app/qr-code/page.tsx`)
Filters and page live in the URL. The page calls `/api/qr-code`, which reads the `qr_code_summary` view
and returns cards (hostname only, never the full URL). Each card links to `/qr-code/[id]`.

**One code and rescan** (`app/qr-code/[id]/page.tsx`)
`/api/qr-code/[id]` returns the code, its scans (newest first) and latest screenshot. **Rescan** calls
`POST /api/qr-code/[id]/rescan`, which looks the URL up server-side, checks the cooldown, starts a new
VirusTotal analysis and refreshes the screenshot in the background; `lib/client/rescan` polls the same route
until the new scan is saved, then the page reloads the code.

## Every file

### app/ — screens

| File | What it does |
|---|---|
| `app/layout.tsx` | Root layout: fonts and <html> |
| `app/page.tsx` | Home: totals, charts, recently flagged |
| `app/upload/page.tsx` | Upload: decode a QR image, show the scan result |
| `app/qr-code/page.tsx` | Library: filter + paginate codes |
| `app/qr-code/[id]/page.tsx` | One code: screenshot, latest scan, timeline, rescan button |

### app/api/ — server routes

| File | What it does |
|---|---|
| `app/api/qr-code/route.ts` | GET list (filters, pages) |
| `app/api/qr-code/stats/route.ts` | GET home-page statistics |
| `app/api/qr-code/[id]/route.ts` | GET one code + its scans |
| `app/api/qr-code/[id]/rescan/route.ts` | POST start rescan / GET poll it |
| `app/api/external/virus-total/route.ts` | POST submit URL / GET poll, saves the scan |
| `app/api/external/site-shot/route.ts` | POST screenshot of a URL |
| `app/api/external/rdap/route.ts` | POST domain registration lookup |

### components/layout

| File | What it does |
|---|---|
| `components/layout/NavBar.tsx` | Top navigation |
| `components/layout/PageShell.tsx` | Page frame: canvas, waves, nav |
| `components/layout/WaveBackground.tsx` | Waves coloured by verdict |

### components/ui

| File | What it does |
|---|---|
| `components/ui/VerdictBadge.tsx` | Verdict + threat pill |
| `components/ui/icons.tsx` | SVG icons |
| `components/ui/styles.ts` | Shared panel class strings |

### components/home

| File | What it does |
|---|---|
| `components/home/ScanDemo.tsx` | Phone-scanning animation |
| `components/home/badgeFor.ts` | Badge for recently-flagged rows |

### components/library

| File | What it does |
|---|---|
| `components/library/ChipGroup.tsx` | Filter chip buttons |
| `components/library/Pagination.tsx` | Prev / 1 2 … 9 / Next |
| `components/library/CodeCard.tsx` | One code in the grid |
| `components/library/QrThumb.tsx` | QR drawn in the browser |

### components/detail

| File | What it does |
|---|---|
| `components/detail/ScanDetails.tsx` | Counts, engines, page info |
| `components/detail/Timeline.tsx` | Expandable scan history |

### components/upload

| File | What it does |
|---|---|
| `components/upload/FileUpload.tsx` | Drop / choose / paste / camera |
| `components/upload/StatusPanels.tsx` | Empty, loading, error panels |
| `components/upload/ResultsDashboard.tsx` | Lays out the scan result |
| `components/upload/VerdictCard.tsx` | Headline, donut, overview |
| `components/upload/ReportPanel.tsx` | Report text to copy |
| `components/upload/EngineTable.tsx` | Per-engine results |
| `components/upload/DonutChart.tsx` | Engine verdict donut |
| `components/upload/CopyButton.tsx` | Copy-to-clipboard button |

### lib/client — browser only

| File | What it does |
|---|---|
| `lib/client/api.ts` | Calls to /api/external/* |
| `lib/client/decode-qr.ts` | Read QR text from an image: browser detector, then jsQR, then ZXing (wasm) for hard photos |
| `lib/client/rescan.ts` | Start + poll a rescan |
| `lib/client/clipboard.ts` | copyText() |
| `lib/client/useInView.ts` | Hook: is it on screen? |

### lib/ — shared by browser and server

| File | What it does |
|---|---|
| `lib/utils/time.ts` | sleep, timeAgo, date formats |
| `lib/utils/url.ts` | URL checks, registrable domain |
| `lib/report/index.ts` | Re-exports report/* |
| `lib/report/verdict.ts` | Verdict + threat-type rules |
| `lib/report/view.ts` | VirusTotal report → ReportView |
| `lib/report/text.ts` | Overview + report text |
| `lib/charts.ts` | Chart.js setup + data |
| `lib/domain.ts` | Shared constants (verdicts, cooldown) |

### lib/server — server only

| File | What it does |
|---|---|
| `lib/server/http.ts` | fail(), id check, query params |
| `lib/server/db/supabase.ts` | Admin client + qrCodeId() |
| `lib/server/db/qr-codes.ts` | Card columns + row mapping |
| `lib/server/db/scans.ts` | Save scans, cooldown check |
| `lib/server/services/virus-total.ts` | VirusTotal client |
| `lib/server/services/screenshots.ts` | Site-Shot capture, cache, storage |
| `lib/server/services/rdap.ts` | RDAP → DomainInfo |

### types/

| File | What it does |
|---|---|
| `types/domain.ts` | App concepts |
| `types/api.ts` | API response shapes |
| `types/external/vt.ts` | Raw VirusTotal shapes |
| `types/external/rdap.ts` | Raw RDAP shapes |

