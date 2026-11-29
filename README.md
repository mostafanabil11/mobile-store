# Apple Store — storefront + admin

A showroom website for an Apple-only reseller. Customers browse iPhone, iPad, Mac, Apple Watch, AirPods and accessories
(new, open box and pre-owned, with battery health, warranty, etc.) and enquire through **WhatsApp** with a prefilled
message. There is no cart or online checkout.

| Part       | Stack                                                                      | Local port |
| ---------- | -------------------------------------------------------------------------- | ---------- |
| `api`      | Express 5 on Cloudflare Workers · D1 (SQLite) + Drizzle · R2 photos · Zod · JWT | 4000       |
| `frontend` | Next.js 16 (App Router) on Cloudflare Workers via OpenNext · React 19 · Tailwind 4 | 3000       |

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
- **Settings:** copy `api/.dev.vars.example` to `api/.dev.vars`. On the first admin request (opening /admin is enough) the API creates the admin from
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

## Apple model catalog

The store keeps its own list of Apple models in D1 (table `catalog_models`), managed in **Admin → Catalog**: name,
category, release date, storage options (case sizes for Apple Watch), colours with swatches, specs and photos.

- **Add product → Start from a model**: search a model and it fills the name, category, specs, the model's storage and
  colour options, and its photos.
- **Products → Fill missing photos**: copies a model's photos (and specs, if empty) to every product without photos.
- **New releases**: add them in Admin → Catalog. Nothing depends on an outside service.

The first time the table is empty, the API inserts a starter list of ~57 models (iPhone 11 to 17, current iPad, Mac,
Apple Watch, AirPods and key accessories) from `api/src/catalog/seed.ts`, borrowing photos from products with the same
name. The specs are headline facts only; check and extend them before relying on them.

## Admin accounts & email

- **Forgot password** (link on the sign-in page) emails a one-time reset link that expires in 30 minutes. Only a hash
  of the link is stored; asking again replaces the previous link, and at most 3 links are sent per hour.
- After a reset or a password change in **Settings**, sessions on other devices are signed out, and a "your password
  was changed" email is sent. Changing the sign-in email notifies the previous address.
- Sign-in, forgot and reset are limited to 8 attempts per minute per IP.

Emails go out through [Brevo](https://www.brevo.com) (free plan: 300 emails/day). Set two secrets on the API Worker:

```bash
cd api
npx wrangler secret put BREVO_API_KEY   # Brevo → SMTP & API → API keys
npx wrangler secret put EMAIL_FROM      # a sender verified in Brevo → Senders
```

Without them (for example locally), emails are printed in the API log instead, links included. Templates live in
`api/src/lib/email-templates.ts`.

## Home page banner

The default banner (`frontend/public/hero.jpg`) is the Deep Blue iPhone 17 Pro render (GSMArena, watermarked, demo only) placed on the site's `#f5f5f7` background at 2:1. Upload your own in **Admin → Settings → Home page**.

The category images are `frontend/public/categories/{iphone,ipad,mac,watch,airpods,accessories}.webp`, 800×800 on
white. The iPhone one is the same iPhone 17 Pro render recoloured to the Silver finish; the others are DummyJSON demo
renders. Replace those six files to change them.

## Environment

`api/wrangler.jsonc` holds the bindings (`DB` = D1, `MEDIA` = R2, `LOGIN_LIMITER`) and plain settings
(`JWT_EXPIRES_IN`, `SEED_DEMO`, `COOKIE_SECURE`). Secrets are set with `npx wrangler secret put`:
`JWT_SECRET` (required), `BREVO_API_KEY` and `EMAIL_FROM` (emails), and `ADMIN_EMAIL` / `ADMIN_PASSWORD` /
`ADMIN_NAME` only if the database has no admin yet. `SITE_URL` (a plain setting) is the address used in email links.
Locally they all come from `api/.dev.vars`.

`frontend/wrangler.jsonc` binds the API Worker as `API` and sets `NEXT_PUBLIC_SITE_URL` (used to link back to the
product inside WhatsApp messages). In `next dev` there is no binding, so the frontend calls `API_URL`
(default `http://localhost:4000`).

## How it fits together

- The browser only talks to the storefront. Route handlers in `frontend/src/app/api` and `frontend/src/app/uploads`
  pass `/api/*` and `/uploads/*` to the API Worker through the service binding, so the admin's `httpOnly` cookie is
  first-party. (A workers.dev Worker can't call another one on the same account over its public URL.)
- Public reads (product lists, filters, product pages, settings) are cached for 5 seconds inside the API Worker
  (`api/src/lib/cache.ts`), so a crowd of visitors shares one database read. Without it, a load test of ~400
  requests/second overloaded D1 ("Too many resources consumed"); with it, ~1,300 requests/second ran with no errors.
  Admin changes clear the cache, so they show up right away (at most 5 seconds on other Worker instances).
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
