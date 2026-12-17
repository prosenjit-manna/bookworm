# Book Worm – Online Bookstore

A full-stack online bookstore: a React + Vite frontend and a Node.js + GraphQL backend on PostgreSQL.

| Folder      | What it holds                                                                     |
| ----------- | --------------------------------------------------------------------------------- |
| `frontend/` | React 19, Vite, Tailwind CSS 4, Apollo Client, React Router                       |
| `backend/`  | Node.js, TypeScript, Express 5, Apollo Server 5, Sequelize (migrations, seeders)  |
| `shared/`   | Seed data (`shared/seed/seed-data.json`) used by the backend seeders and mock API |
| `design/`   | Design tokens (`design/tokens/theme.css`) and reference screens                   |

The repo root holds shared tooling (ESLint, Prettier), `docker-compose.yml` for the database and the single `.env` file that the backend, frontend and Docker all read.

## Prerequisites

- **Node.js 24 or later** (see `.nvmrc`; with nvm run `nvm use`)
- **npm** (comes with Node.js)
- **Docker** or **Podman** with Compose, to run PostgreSQL 16. You can use your own PostgreSQL 16 instead.

## 1. Clone and install

```bash
git clone <repo-url> bookworm
cd bookworm

nvm use                       # optional: switch to Node 24

npm install                   # root tooling (lint, format)
npm install --prefix backend
npm install --prefix frontend
```

## 2. Configure the environment

All settings live in one `.env` file in the repo root.

```bash
cp .env.example .env
```

Then edit `.env` and set at least:

| Variable                 | What to set                                                 |
| ------------------------ | ----------------------------------------------------------- |
| `POSTGRES_PASSWORD`      | Any password for the local database                         |
| `JWT_SECRET`             | A long random string (at least 16 characters)               |
| `SEED_ADMIN_PASSWORD`    | Password for the seeded admin account                       |
| `SEED_CUSTOMER_PASSWORD` | Password for the seeded customer accounts                   |
| `GRAPHQL_MOCK`           | `false` to use the real backend, `true` to use the mock API |

To generate a secret: `openssl rand -base64 48`.

PayPal is optional. Leave `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` and `VITE_PAYPAL_CLIENT_ID` blank to keep it off. To turn it on, create a sandbox app at [developer.paypal.com](https://developer.paypal.com) and set both the ID and the secret.

Never commit `.env`; it is already in `.gitignore`.

## 3. Start the database

```bash
docker compose up -d db       # or: podman compose up -d db
docker compose ps             # wait until bookworm-db shows "healthy"
```

This starts PostgreSQL 16 on `POSTGRES_PORT` (default `5432`) with the database, user and password from `.env`. Data is kept in the `pgdata` volume.

If port 5432 is already used by another PostgreSQL, set `POSTGRES_PORT` in `.env` to a free port (for example `5433`).

## 4. Create the tables and load seed data

```bash
cd backend
npm run db:migrate            # create the tables
npm run db:seed               # load books, writers, store, coupons, users and sample orders
```

## 5. Run the app

Use two terminals.

**Backend** (GraphQL API on http://localhost:4000/graphql):

```bash
cd backend
npm run dev
```

Check it is up: http://localhost:4000/health

**Frontend** (http://localhost:5173):

```bash
cd frontend
npm run dev
```

In development the Vite dev server forwards `/graphql` and `/uploads` to the backend, so no CORS setup is needed.

### Frontend only (mock API)

To work on the UI without the backend or database, set `GRAPHQL_MOCK=true` in `.env` and run only `npm run dev` in `frontend/`. The mock answers from `backend/src/graphql/schema.graphql`: login, `me` and the store config are real, and the rest is generated filler data.

## Log in

The seeders create these local accounts. Their passwords are the values you set in `.env`.

| Role     | E-mail                        | Password variable        |
| -------- | ----------------------------- | ------------------------ |
| Admin    | `admin@bookworm.local`        | `SEED_ADMIN_PASSWORD`    |
| Customer | `john.smith@bookworm.local`   | `SEED_CUSTOMER_PASSWORD` |
| Customer | `priya.sharma@bookworm.local` | `SEED_CUSTOMER_PASSWORD` |
| Customer | `aarav.mehta@bookworm.local`  | `SEED_CUSTOMER_PASSWORD` |

- The Admin Console is at http://localhost:5173/admin.
- John Smith has a cart, an address, gift points and past orders: use him to test checkout.
- Aarav Mehta is a brand-new customer with no orders.
- You can also browse as a guest without logging in.

Test coupons: `WELCOME100` (₹100 off orders of ₹499+), `READ10` (10% off, up to ₹150), `OLDSALE50` (expired).

These accounts are for local development only.

## Scripts

### Root

| Command                | What it does                     |
| ---------------------- | -------------------------------- |
| `npm run lint`         | Run ESLint on the whole repo     |
| `npm run lint:fix`     | Run ESLint and fix what it can   |
| `npm run format`       | Format all files with Prettier   |
| `npm run format:check` | Check formatting without writing |

### Backend (`backend/`)

| Command                     | What it does                                               |
| --------------------------- | ---------------------------------------------------------- |
| `npm run dev`               | Start the API with reload on save                          |
| `npm run build`             | Compile TypeScript to `dist/`                              |
| `npm start`                 | Run the compiled API from `dist/`                          |
| `npm run typecheck`         | Type-check without building                                |
| `npm run db:migrate`        | Apply pending migrations                                   |
| `npm run db:migrate:status` | List applied and pending migrations                        |
| `npm run db:migrate:undo`   | Undo the last migration                                    |
| `npm run db:seed`           | Run seeders that have not run yet                          |
| `npm run db:seed:undo`      | Remove all seed data                                       |
| `npm run db:reset`          | Drop all tables, migrate and seed again (deletes all data) |

### Frontend (`frontend/`)

| Command             | What it does                           |
| ------------------- | -------------------------------------- |
| `npm run dev`       | Start the Vite dev server on port 5173 |
| `npm run build`     | Type-check and build to `dist/`        |
| `npm run preview`   | Serve the production build locally     |
| `npm run typecheck` | Type-check without building            |

## API testing with Insomnia

Import `backend/insomnia/bookworm.insomnia.json` into Insomnia. In its environment, set `seed_admin_password` and `seed_customer_password` to the same values as in `.env`. The login requests save the token for the other requests.

## Troubleshooting

| Problem                                                   | Fix                                                                                                                   |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `Invalid environment settings (see .env.example)`         | A required value in `.env` is missing or invalid. The message lists which one.                                        |
| `POSTGRES_PASSWORD is not set` during `db:migrate`        | Create `.env` in the repo root (`cp .env.example .env`) and fill it in.                                               |
| `Port 4000 is already in use`                             | Stop the other process or change `BACKEND_PORT` (and `GRAPHQL_PROXY_TARGET`) in `.env`.                               |
| Frontend shows network errors                             | Start the backend first, or set `GRAPHQL_MOCK=true`.                                                                  |
| `db:seed` prints "No seeders found." but tables are empty | Seeders are already recorded. Reload with `npm run db:seed:undo && npm run db:seed`.                                  |
| Login fails for seeded users                              | Set `SEED_ADMIN_PASSWORD` / `SEED_CUSTOMER_PASSWORD` before seeding. If you changed them later, reload the seed data. |
| Start over with a clean database                          | `docker compose down -v` (deletes the volume), then `docker compose up -d db` and repeat step 4.                      |
