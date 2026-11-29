# Apple Store — storefront + admin

A showroom website for an Apple-only reseller. Customers browse iPhone, iPad, Mac, Apple Watch, AirPods and accessories
(new, open box and pre-owned, with battery health, warranty, etc.) and enquire through **WhatsApp** with a prefilled
message. There is no cart or online checkout.

| Part       | Stack                                                                      | Local port |
| ---------- | -------------------------------------------------------------------------- | ---------- |
| `api`      | Express 5 on Cloudflare Workers · D1 (SQLite) + Drizzle · R2 photos · Zod · JWT | 4000       |
| `frontend` | Next.js 16 (App Router) on Cloudflare Workers via OpenNext · React 19 · Tailwind 4 | 3000       |

`backend/` is the previous NestJS + MongoDB API. It is no longer used and can be deleted.

## Run it locally

```bash
cd api && npm install && npm run db:migrate:local && npm run dev
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:3000 for the store and http://localhost:3000/admin for the dashboard.

- **Local database:** `wrangler dev` keeps a local D1 database and R2 bucket in `api/.wrangler/`. Nothing touches the
  live data unless a command says `--remote`.
- **Settings:** copy `api/.dev.vars.example` to `api/.dev.vars`. On the first request the API creates the admin from
  `ADMIN_EMAIL` / `ADMIN_PASSWORD` (if there is none) and, with `SEED_DEMO=true`, 12 demo products.
- **Browse the data (like Compass):** `cd api && npm run db:studio` opens Drizzle Studio on the local database. To browse
  the live one, put `D1_REMOTE=1`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_D1_TOKEN` (a D1-only API token) in
  `api/.env`. The Cloudflare dashboard → D1 also has a table viewer and SQL console.
- **Copy the live data to your machine:** `npx wrangler d1 export mobile-store --remote --output prod.sql`, then
  `npx wrangler d1 execute mobile-store --local --file prod.sql` (photos are not copied).

### Changing the database

1. Edit `api/src/db/schema.ts`.
2. `npm run db:generate` writes a migration into `api/migrations/`.
3. `npm run db:migrate:local`, test, then `npm run db:migrate:remote` when deploying.

## Device catalog (demo photos & specs)

The admin can prefill products from two free, no-key sources:

| Source | Covers | Photos |
| ------ | ------ | ------ |
| [phone-specs-api](https://github.com/azharimm/phone-specs-api) (GSMArena data) | iPhone, iPad, Apple Watch + full specs | GSMArena shots (small watermark) |
| [DummyJSON](https://dummyjson.com) | MacBook Pro 14″, AirPods, AirPods Max, MagSafe Battery Pack, chargers, HomePod mini | Clean studio renders |

- **Add product → Start from a model**: search a model and it fills the name, category, specs, the model's real storage
  and colour options, and copies its photos into R2.
- **Products → Fill missing photos**: adds catalog photos (and specs, if empty) to every product without photos.

This is for demos only: replace the photos with your own or licensed ones before a real launch. The phone source is set
by `CATALOG_API_URL`.

## Home page banner

The default banner (`frontend/public/hero.jpg`) is the Deep Blue iPhone 17 Pro catalog render (GSMArena, watermarked,
demo only) placed on the site's `#f5f5f7` background at 2:1. Upload your own in **Admin → Settings → Home page**.

The category images are `frontend/public/categories/{iphone,ipad,mac,watch,airpods,accessories}.webp`, 800×800 on
white. The iPhone one is the same iPhone 17 Pro render recoloured to the Silver finish; the others are DummyJSON demo
renders. Replace those six files to change them.

## Environment

`api/wrangler.jsonc` holds the bindings (`DB` = D1, `MEDIA` = R2, `LOGIN_LIMITER`) and plain settings
(`JWT_EXPIRES_IN`, `CATALOG_API_URL`, `SEED_DEMO`, `COOKIE_SECURE`). Secrets are set with `npx wrangler secret put`:
`JWT_SECRET` (required), and `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` only if the database has no admin yet.
Locally they all come from `api/.dev.vars`.

`frontend/wrangler.jsonc` binds the API Worker as `API` and sets `NEXT_PUBLIC_SITE_URL` (used to link back to the
product inside WhatsApp messages). In `next dev` there is no binding, so the frontend calls `API_URL`
(default `http://localhost:4000`).

## How it fits together

- The browser only talks to the storefront. Route handlers in `frontend/src/app/api` and `frontend/src/app/uploads`
  pass `/api/*` and `/uploads/*` to the API Worker through the service binding, so the admin's `httpOnly` cookie is
  first-party. (A workers.dev Worker can't call another one on the same account over its public URL.)
- Store pages fetch fresh data on every request, so admin changes show up immediately.
- Photos are stored in R2 and served at `/uploads/<file>` with a one-year cache (file names are never reused).
- Admin pages redirect to the login page on the client; the API checks the JWT on every admin request.
- Login is limited to 8 attempts per minute per IP (Workers rate limiting binding).
- Products without photos show a placeholder.

## API

Public

| Method | Path                            | Notes                                                   |
| ------ | ------------------------------- | ------------------------------------------------------- |
| GET    | `/api/products`                 | `q, category, condition, storage, minPrice, maxPrice, featured, sort, page, limit` |
| GET    | `/api/products/facets`          | Counts per category/condition, storage options, price range |
| GET    | `/api/products/:slug`           | Available or reserved products only                     |
| GET    | `/api/products/:slug/related`   |                                                         |
| GET    | `/api/settings`                 | Store name, WhatsApp number, currency, contact, hero text |

Admin (cookie or `Authorization: Bearer`)

| Method | Path                               |
| ------ | ---------------------------------- |
| POST   | `/api/auth/login`, `/api/auth/logout` |
| GET/PATCH | `/api/auth/me`                  |
| PATCH  | `/api/auth/password`               |
| GET    | `/api/admin/products`, `/api/admin/products/stats`, `/api/admin/products/:id` |
| POST   | `/api/admin/products`              |
| PATCH  | `/api/admin/products/:id`, `/api/admin/products/:id/status` |
| DELETE | `/api/admin/products/:id`          |
| POST   | `/api/admin/uploads` (multipart `files`, up to 10 images) |
| PUT    | `/api/admin/settings`              |

## Product fields

`name, category (iphone|ipad|mac|watch|airpods|accessories), condition (new|open-box|used), storage, color, colorHex,
batteryHealth, price, compareAtPrice, warranty, region (version/SIM), inTheBox, description, specs[{label,value}],
images[], status (available|reserved|sold|hidden), featured, quantity`.

Sold and hidden products never appear in the store.

## Open decisions (to discuss)

- Store name, currency and WhatsApp number (set in **Admin → Settings**).
- Product logic: variants vs. one listing per unit, which fields are required, warranty rules.
- Design iterations.

## Deployment

Everything runs on Cloudflare (Workers Paid plan, $5/month for the account):

- Store: https://mobile-store.mostafa-nabil-arafa01.workers.dev (admin at `/admin`)
- API: https://mobile-store-api.mostafa-nabil-arafa01.workers.dev/api (Worker `mobile-store-api`)
- Database: D1 `mobile-store` (Western Europe). Photos: R2 bucket `mobile-store-media`.

| Part | Host | Deploy |
| ---- | ---- | ------ |
| API | Cloudflare Worker `mobile-store-api` | `cd api && npm run db:migrate:remote && npm run deploy` |
| Store + admin | Cloudflare Worker `mobile-store` ([OpenNext](https://opennext.js.org/cloudflare)) | see below |
| Database / photos | D1 + R2 | created with `wrangler d1 create` / `wrangler r2 bucket create` |

**Frontend.** `NEXT_PUBLIC_SITE_URL` is inlined at build time. Move `frontend/.dev.vars` aside while building (it would
override the production values), then:

```bash
cd frontend && NEXT_PUBLIC_SITE_URL=https://<site> npm run deploy
```

Deploy the API first when both change: the store calls it by name through the service binding.

**Backups.** D1 Time Travel can restore the database to any minute of the last 30 days:
`npx wrangler d1 time-travel restore mobile-store --timestamp <unix time>`. For a copy to keep:
`npx wrangler d1 export mobile-store --remote --output backup.sql`.

**Moving data from MongoDB.** `api/scripts/import-mongo.mjs` copies products, settings, admins and their GridFS photos
into D1 and R2 (`--local` or `--remote`), replacing what is there:

```bash
cd api && MONGODB_URI="<mongodb uri>" node scripts/import-mongo.mjs --db mobile-store --remote
```

Two Next.js features are off because OpenNext on Workers doesn't support them yet: Cache Components (pages hang)
and the Node.js `proxy.ts` middleware (signed-in requests fail).
