# JAWIR — Performance & Database Report (Phase 07D)

## 1. Database Measurements (Neon PostgreSQL `pg_version: 18`, `aws-ap-southeast-1`)
- **Plan & Footprint:** Neon Free (`free_v3`), `35.3 MB` / `1024 MB` logical storage, `13.7 MB` data transfer, `0.25–2 CU` autoscaling.
- **Representative Query (`EXPLAIN ANALYZE` on `tasks`):**
  - `Planning Time: 0.158 ms`
  - `Execution Time: 0.051 ms` (in-memory quicksort `25kB`, `shared hit=6`)
- **Connection Strategy:** `@neondatabase/serverless` HTTP driver (`src/db/index.ts`) with lazy initialization, zero persistent connection leaks, and bounded queries (`LIMIT 10–100`) across all dashboards and engines.

## 2. Application Build & Bundle Baseline
- **Routes Compiled:** `19` routes (`npm run build` exited `0`, TypeScript `~4.2s`, static pages `~262ms`).
- **Rendering Strategy:** Server Components by default (`cacheComponents: true`, `partialPrefetching: true`), avoiding client-side waterfalls and polling.
- **Laboratory vs Field Data:** Local server measurements and build metrics are verified; real-user Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`) on `https://ai-jawir.vercel.app` should be measured via Vercel Speed Insights or Lighthouse against the live HTTPS origin.
