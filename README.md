# SmartStock Intelligence

SmartStock is a retail inventory and smart-rack management app rebuilt with **Next.js**, **React**, **TypeScript**, and **Convex**. Its FreshMart demo store includes a product catalog, simulated load-cell racks, inventory movements, alerts, restocking workflows, and movement-based estimates.

## Features

- Live inventory dashboard with stock value, category distribution, rack health, recent movements, and alerts
- Rack monitoring with status/category/search filters, sensor readings, sensor connection controls, and restocking
- Rack configuration and product inventory views
- Stock analytics, sales estimates, and demand forecasts based on recorded movements
- Alert acknowledgement and resolution
- Restock request creation and receipt tracking
- Sensor health, battery, signal, and reading history
- CSV exports for inventory, movement, rack performance, low stock, sensor health, and restocking
- Store settings persisted in Convex
- Convex reactive queries keep open screens synchronized
- Convex cron-driven simulated sensor cycles

The demo data is generated in Convex the first time the app connects to an empty deployment: 36 products, 28 racks, suppliers, alerts, restock requests, and sample movement/readings history. It does not import the old local SQLite database.

## Requirements

- Node.js 20.9 or later
- npm
- A Convex account and deployment

## Run locally

Install dependencies:

```powershell
npm install
```

In the project directory, start Convex and follow its prompts to sign in and create/select a development deployment:

```powershell
npx convex dev
```

Convex creates `.env.local` with the deployment URL and watches the `convex/` functions and schema. In a second terminal, start Next.js:

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). If the Convex URL is not configured, the app shows setup instructions instead of silently using local or mock storage.

## Project structure

```text
src/
  app/                 Next.js App Router pages and global styles
  components/          Application UI and Convex provider
  lib/                 Shared types and typed Convex references
convex/
  schema.ts            Convex database schema and indexes
  workspace.ts         Queries, demo seeding, and inventory mutations
```

## Data model

Convex stores settings, suppliers, products, racks, sensor readings, stock movements, restock requests, alerts, snapshots, and simulator state. Rack quantity and status are kept in sync with the recorded sensor weight and product weight by the inventory mutations.

The database is configured in [convex/schema.ts](./convex/schema.ts). Backend queries and mutations are in [convex/workspace.ts](./convex/workspace.ts).

## Verification

```powershell
npm run typecheck
npm run lint
npm run build
```

## Deploy

Deploy the Convex backend first:

```powershell
npx convex deploy
```

Set `NEXT_PUBLIC_CONVEX_URL` in the frontend host to the URL for the production Convex deployment. For Vercel, import this repository as a Next.js project, add that environment variable, and deploy. Keep the frontend and Convex deployments pointed at the same environment.

## Notes

- Sensor updates are simulated by a Convex cron job (one-minute schedule, configurable poll interval); no physical gateway or point-of-sale integration is included.
- Forecasts are estimates derived from recent stock movements, not guaranteed predictions.
- This prototype does not include user authentication or role-based access control. Add those before exposing operational data publicly.
- The previous Django/SQLite source is no longer used by the Next.js app. The ignored local `db.sqlite3` is left in place and is not imported.
