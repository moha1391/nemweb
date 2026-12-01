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
git clone https://github.com/moha1391-ai/nemweb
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
| `DATABASE_DRIVER` | Tom = postgres.js over TCP. `neon-http` = Neons serverless-driver over HTTPS. |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Superadmin (seed-scriptet). |
| `PUBLIC_BASE_URL` | Den offentlige adresse, som links i e-mails peger på. |
| `VITE_PUBLIC_BASE_DOMAIN` | Fx `nemweb.dk`. Slår subdomænerne til. Bages ind ved build. |
| `IP_HEADER` | Kun bag Cloudflare: `cf-connecting-ip`. Ellers tom. |
| `TRUSTED_PROXY_HOPS` | Antal proxyer foran appen (Render alene: `1`). |
| `AI_DAILY_LIMIT` | Højst så mange AI-kald i døgnet i alt (standard 400). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Afsendelse af e-mails via Resend. Uden nøgle logges de kun. |
| `UNSPLASH_ACCESS_KEY` | Fotobank i guiden og editoren. Uden nøgle er den skjult. |
| `STRIPE_*`, `GOOGLE_*`, `ANTHROPIC_API_KEY` | Senere faser. |

## Sæt online (test uden domæne): Render + Neon

Begge har en gratis plan. Renders gratis plan går i dvale efter 15 minutters inaktivitet, så første besøg derefter tager op til et minut.

1. **Database (Neon):** projektet er sat op med Neon CLI'en (`neon.ts`, branch `production`, Frankfurt). `neon env pull` henter `DATABASE_URL` (poolet) og `DATABASE_URL_UNPOOLED` (direkte) til `.env`.
2. **Server (Render):** på [render.com](https://render.com) log ind med GitHub, vælg **New → Blueprint** og repoet `nemweb`. `render.yaml` sætter resten op.
3. Udfyld variablerne, Render spørger om:
   - `DATABASE_URL` og `DATABASE_URL_UNPOOLED`: fra Neon (Console → Connect, med og uden "Connection pooling")
   - `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: din superadmin
   - `PUBLIC_BASE_URL`: adressen Render giver tjenesten, fx `https://nemweb.onrender.com`
   - `RESEND_API_KEY`: kan stå tom
4. Hvert push til `main` deployer automatisk. Ved start køres migrationer og seed (`scripts/start.sh`).

`Dockerfile` virker også på andre værter (Railway, Fly.io, Koyeb, en VPS).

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
| `bun run build` | Build (`NITRO_PRESET=node-server` til Node/Docker) |
| `bun run db:generate` | Ny migration efter ændring i `src/server/db/schema.ts` |
| `bun run db:migrate` | Kør migrationer mod Postgres i `DATABASE_URL` |
| `bun run db:seed` | Opret/opdatér superadmin |

## Struktur

- `src/routes/`: sider (`admin/`, `portal/`, offentlige sider)
- `src/functions/`: serverfunktioner, som klienten kalder; hver tjekker rolle på serveren
- `src/server/`: kun server: database, login, e-mail, audit
- `src/lib/`: delt kode, bl.a. design-motoren (`src/lib/design/`)
- `drizzle/`: SQL-migrationer
