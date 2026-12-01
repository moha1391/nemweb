# NemWeb

Hjemmesider til små virksomheder: offentlig side (nemweb.dk), kundeportal og admin-backend i én TanStack Start-app.

| Område | Lokalt | I produktion med domæne |
| --- | --- | --- |
| Offentlig side | `/` | `nemweb.dk` |
| Kundeportal | `/portal` | `portal.nemweb.dk` |
| Admin | `/admin` | `admin.nemweb.dk` |

Indtil `VITE_PUBLIC_BASE_DOMAIN` er sat, bruges stierne `/portal` og `/admin` også i produktion.

## Kør lokalt

Kræver [Bun](https://bun.sh) og Git. Databasen er indlejret (PGlite i `./.data/pglite`), så der skal ikke installeres Postgres.

```sh
git clone https://github.com/moha1391/nemweb
cd nemweb
bun install
cp .env.example .env      # udfyld ADMIN_USERNAME, ADMIN_EMAIL og ADMIN_PASSWORD
bun run db:seed           # opretter superadmin fra .env
bun run dev               # http://localhost:8080
```

- Admin: `http://localhost:8080/admin`, log ind med værdierne fra `.env`.
- Kundeportal: `http://localhost:8080/portal`. Uden `RESEND_API_KEY` sendes mails ikke, men kan ses under **Udbakke** i admin (fx bekræftelseslinket ved oprettelse).

## Superadmin

Superadmin oprettes kun via `bun run db:seed`, som læser `ADMIN_USERNAME`, `ADMIN_EMAIL` og `ADMIN_PASSWORD` fra miljøet. Kodeordet skal være mindst 14 tegn og gemmes som argon2id-hash. Kør scriptet igen med et nyt kodeord for at skifte det; så logges eksisterende admin-sessioner ud. Er værdierne uændrede, rører scriptet ikke brugeren.

## Miljøvariabler

| Variabel | Bruges til |
| --- | --- |
| `DATABASE_URL` | Postgres (`postgres://…`), poolet forbindelse. Tom lokalt = indlejret PGlite. |
| `DATABASE_URL_UNPOOLED` | Direkte forbindelse, bruges af migrationer (Neon). |
| `DATABASE_DRIVER` | Tom = postgres.js over TCP (også på Vercel). `neon-http` = Neons serverless-driver over HTTPS (uden transaktioner). |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Superadmin (seed-scriptet). |
| `PUBLIC_BASE_URL` | Den offentlige adresse, som links i e-mails peger på. |
| `VITE_PUBLIC_BASE_DOMAIN` | Fx `nemweb.dk`. Slår subdomænerne til. Bages ind ved build. |
| `IP_HEADER` | Kun bag Cloudflare: `cf-connecting-ip`. Ellers tom (på Vercel bruges `x-real-ip` automatisk). |
| `TRUSTED_PROXY_HOPS` | Antal proxyer foran appen, når der ikke bruges `IP_HEADER` (standard `1`). |
| `CRON_SECRET` | Hemmelighed til Vercel Cron, som kalder `/cron/reminders`. |
| `AI_DAILY_LIMIT` | Højst så mange AI-kald i døgnet i alt (standard 400). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Afsendelse af e-mails via Resend. Uden nøgle logges de kun. |
| `UNSPLASH_ACCESS_KEY` | Fotobank i guiden og editoren. Uden nøgle er den skjult. |
| `STRIPE_*`, `GOOGLE_*`, `ANTHROPIC_API_KEY` | Senere faser. |

## Sæt online: Vercel + Neon

Begge har en gratis plan. Appen kører som serverless-funktioner på Vercel (region Frankfurt, `fra1`), og databasen ligger på Neon (Frankfurt).

1. **Database (Neon):** projektet er sat op med Neon CLI'en (`neon.ts`, branch `production`, Frankfurt). `neon env pull` henter `DATABASE_URL` (poolet) og `DATABASE_URL_UNPOOLED` (direkte) til `.env`.
2. **Projekt (Vercel):** på [vercel.com](https://vercel.com) log ind med GitHub, vælg **Add New → Project** og repoet `nemweb`. `vercel.json` sætter build, region og cron op, så indstillingerne under *Build and Output Settings* skal ikke ændres.
3. Under **Settings → Environment Variables** (miljø: *Production*):
   - `DATABASE_URL` og `DATABASE_URL_UNPOOLED`: fra Neon (Console → Connect, med og uden "Connection pooling"). Lad `DATABASE_DRIVER` være tom: appen bruger transaktioner, som Neons HTTP-driver ikke har.
   - `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: din superadmin
   - `PUBLIC_BASE_URL`: adressen Vercel giver projektet, fx `https://nemweb.vercel.app`
   - `CRON_SECRET`: en lang tilfældig streng (fx `openssl rand -hex 32`). Vercel sender den med, når den kalder `/cron/reminders`.
   - `RESEND_API_KEY`, `EMAIL_FROM`, `UNSPLASH_ACCESS_KEY`, `ANTHROPIC_API_KEY`: efter behov
   - `VITE_PUBLIC_BASE_DOMAIN`: først når domænet er sat op (bages ind ved build)
4. Hvert push til `main` deployer automatisk. Før build køres migrationer og seed (`scripts/vercel-build.sh`).
5. **Previews:** pull requests får en preview-adresse. Giv *Preview* sin egen database (fx Neons Vercel-integration, der laver en Neon-branch pr. preview), eller sæt ikke `DATABASE_URL` for *Preview*. Ellers kører previews migrationer mod produktionsdatabasen.

**Forskelle fra en almindelig Node-server:**

- **Booking-påmindelser** sendes af Vercel Cron (`vercel.json`), én gang i døgnet kl. 16 UTC (17/18 dansk tid) for bookinger det næste døgn. Vercels gratis plan tillader kun daglige cron-jobs; på Pro kan `schedule` sættes til `*/10 * * * *`.
- **Låse** (fx "én booking ad gangen pr. side") ligger i tabellen `locks`, fordi Vercel kan køre flere kopier af appen samtidig.
- **Klientens IP** til rate limiting læses fra `x-real-ip`, som Vercel selv sætter.
- **Forespørgsler** må højst fylde 4,5 MB på Vercel. Billeder er højst 3 MB efter komprimering, så upload holder sig under.

`Dockerfile` virker stadig på værter med en almindelig Node-server (Railway, Fly.io, Koyeb, en VPS). Der sender serveren selv påmindelser hvert tiende minut.

## Fotobank (Unsplash)

Kunderne kan hente gratis billeder fra Unsplash i guiden ("Find billeder til mig" / "Vælg selv fra fotobank") og i editoren ("Vælg fra fotobank"). Unsplash' API-regler, som koden følger:

- Nøglen bruges kun på serveren (`src/server/stock.ts`).
- Billederne vises direkte fra Unsplash' adresser (hotlinking), de kopieres ikke til vores lager.
- Når et billede vælges, kaldes billedets `download_location`.
- Kundens side krediterer fotografen og Unsplash nederst ("Fotos: … på Unsplash", med `utm_source=nemweb`).

I admin → Skabeloner vælges op til 6 billeder pr. branche fra fotobanken. De bruges i designene på `/skabeloner` og i kundens forslag, indtil kunden vælger egne billeder.

Opsætning: opret en app på https://unsplash.com/oauth/applications (navnet må ikke indeholde "Unsplash") og sæt `UNSPLASH_ACCESS_KEY`. En ny app er i demo-tilstand med 50 forespørgsler i timen (søgninger caches en time). Ansøg om produktion i Unsplash' dashboard, når der er rigtige kunder; de kræver skærmbilleder, der viser krediteringen.

## Kommandoer

| Kommando | |
| --- | --- |
| `bun run dev` | Udviklingsserver |
| `bun run test` | Tests (Vitest, bruger en database i hukommelsen) |
| `bun run build` | Build (`NITRO_PRESET=vercel` til Vercel, `node-server` til Node/Docker) |
| `bun run db:generate` | Ny migration efter ændring i `src/server/db/schema.ts` |
| `bun run db:migrate` | Kør migrationer mod Postgres i `DATABASE_URL` |
| `bun run db:seed` | Opret/opdatér superadmin |

## Struktur

- `src/routes/`: sider (`admin/`, `portal/`, offentlige sider)
- `src/functions/`: serverfunktioner, som klienten kalder; hver tjekker rolle på serveren
- `src/server/`: kun server: database, login, e-mail, audit
- `src/lib/`: delt kode, bl.a. design-motoren (`src/lib/design/`)
- `drizzle/`: SQL-migrationer
