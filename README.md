# DJ Puni — Music Frontend

A Persian RTL music discovery interface built with Next.js, React and TypeScript. It includes a responsive catalog, music player, favorites, account screens and checkout interfaces.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm ci
```

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_ENABLE_DEMO_DATA=true` for a local preview with sample cards and two original 12-second instrumental recordings. Then run:

```bash
npm run dev
```

Open http://localhost:3000. Sample playback works without a backend; purchases and account features require an authorized backend. For live data, set `BACKEND_URL` in `.env.local` to your own API base, including `/api/v1`, and disable demo mode. Never commit credentials or production environment files.

## Checks

```bash
npm run lint
npm run typecheck
npm run test:player
npm run test:music
npm run build
npm run test:runtime
```

The runtime check requires a completed build and uses a local fixture backend. Seven existing lint warnings remain.

## Structure

- `app/` contains Next.js pages and route handlers.
- `components/` contains screens, the player and shared controls.
- `lib/` contains API clients, state helpers and demo data.
- `styles/` contains Sass and shared styling.
- `public/assets/` contains preview artwork, fonts and local sample audio.

## Assets and rights

This preview contains the original fonts, images, branding and hero video. The owner has authorized publication of these assets. Separate permission may be needed for reuse. The sample audio was generated for this preview with Sound.
