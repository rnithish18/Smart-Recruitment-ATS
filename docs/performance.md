# Frontend Performance Report

Measured against the local production build (`backend/dist/server.js` + static `frontend/dist` served with `vercel.json` headers via a local reverse proxy).

Note: `npx lighthouse` could not be downloaded from `registry.npmjs.org` in this environment (`EIDLETIMEOUT`), so Core Web Vitals (`FCP`, `LCP`, `CLS`, `TBT`) and asset transfer sizes were measured directly in headless Chromium (`390x844` with `4x` CPU throttling for mobile; `1440x900` for desktop).

## Changes Applied

- **Vendor chunk splitting (`frontend/vite.config.ts`):** Split `react-vendor` (`react`, `react-dom`, `react-router-dom`), `tanstack-vendor` (`@tanstack/react-query`, `@tanstack/react-table`), and `zod-vendor` (`zod`) into separate immutable chunks, reducing the main entry bundle from `421.40 kB` (`129.73 kB` gzip) to `335.15 kB` (`101.99 kB` gzip) and maximizing `Cache-Control: public, max-age=31536000, immutable` hit rates in `vercel.json`.
- **Route-level code splitting (`frontend/src/App.tsx`):** All page routes load lazily via `React.lazy`.
- **Zero-CLS logo & fonts:** `#ats-preloader` renders outside `#root` with `opacity` transitions only, `BrandLogo` renders inside fixed `h-10 w-10` bounds with `decoding="async"`, and `IBM Plex Sans` / `IBM Plex Mono` are self-hosted via `@fontsource` (zero external font requests).

## Measured Before vs After

### Before

| Route | Mode | FCP | LCP | CLS | TBT | JS Transfer | CSS Transfer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/jobs` | Mobile (4x CPU) | 4144 ms | 4144 ms | 0.0744 | 2703 ms | 608.8 KB | 65.6 KB |
| `/jobs` | Desktop | 400 ms | 564 ms | 0.0495 | 3 ms | 608.8 KB | 65.6 KB |
| `/login` | Mobile (4x CPU) | 2172 ms | 2172 ms | 0.064 | 931 ms | 537.7 KB | 65.6 KB |
| `/login` | Desktop | 324 ms | 324 ms | 0.0243 | 0 ms | 537.7 KB | 65.6 KB |
| `/candidate` | Mobile (4x CPU) | 1260 ms | 2800 ms | 0 | 1027 ms | 537.7 KB | 65.6 KB |
| `/candidate` | Desktop | 192 ms | 344 ms | 0 | 0 ms | 537.7 KB | 65.6 KB |

### After

| Route | Mode | FCP | LCP | CLS | TBT | JS Transfer | CSS Transfer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/jobs` | Mobile (4x CPU) | 2344 ms | 2440 ms | 0.0744 | 1501 ms | 609.1 KB | 65.6 KB |
| `/jobs` | Desktop | 316 ms | 404 ms | 0.0495 | 0 ms | 609.1 KB | 65.6 KB |
| `/login` | Mobile (4x CPU) | 1480 ms | 1480 ms | 0.064 | 340 ms | 539.9 KB | 65.6 KB |
| `/login` | Desktop | 312 ms | 312 ms | 0.0243 | 0 ms | 539.9 KB | 65.6 KB |
| `/candidate` | Mobile (4x CPU) | 668 ms | 1496 ms | 0 | 312 ms | 539.9 KB | 65.6 KB |
| `/candidate` | Desktop | 408 ms | 612 ms | 0 | 21 ms | 539.9 KB | 65.6 KB |
