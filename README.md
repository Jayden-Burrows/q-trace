# Q-trace

Upload a photo of a QR code and see where it leads (and what security engines think) before you open it.
Every scan is stored in a public library with a screenshot and a history you can rescan.

**Stack:** Next.js (App Router, Cache Components) · React · Tailwind CSS v4 · Supabase · VirusTotal ·
Site-Shot · RDAP

## Run it

```bash
npm install
npm run dev
```

Environment variables (`.env.local`):

| Variable | Used for |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | database + screenshot storage |
| `VIRUS_TOTAL_API_KEY` | link analysis |
| `SITE_SHOT_API_KEY` | page screenshots |

The database schema is in `supabase/schema.sql`.

`npm install` also copies `zxing_reader.wasm` into `public/` (see `scripts/copy-wasm.mjs`). It is the
fallback QR decoder for hard photos and is only downloaded by the browser when the quick decoders fail.
The file is generated, so it can be git-ignored; a build runs `npm install`, which recreates it.

## Where things are

```
app/            routes: pages and the JSON API
components/     UI, grouped by page (layout and ui are shared)
lib/            client/ (browser), utils/ + report/ (shared), server/ (db, services)
types/          domain, api, and raw third-party shapes
docs/           architecture diagrams and a description of every file
supabase/       database schema
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the folder map, the file map and the main flows.

## Code style

Formatting is Prettier (`.prettierrc.json`): `npx prettier --write .`
