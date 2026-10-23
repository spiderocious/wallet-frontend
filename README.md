# wallet-frontend

A toy wallet with one rule: the device holds intent, the server holds the balance. Built for the DevFest Akure 2026 workshop *Designing Offline Enabled Data Intensive Web Apps: Web Workers, Cache Strategy, Storage Tiers, Sync, Queues, and Runtime Observability*.

Live: https://devfest-akure-wallet.netlify.app (sign up with any phone; presenter `08030000000` / `1234`, stage view at `/stage`). API: [wallet-backend](https://github.com/spiderocious/wallet-backend). Sibling demo: [fieldkit-frontend](https://github.com/spiderocious/fieldkit-frontend).

Demo recordings in [qa/artifacts/videos](qa/artifacts/videos): the phone, the stage, and a side-by-side cut. Screenshots in [qa/artifacts/screenshots](qa/artifacts/screenshots).

## What the phone knows and what it does not

| Number | Where it comes from |
|---|---|
| Balance the server confirmed | the last answer the server gave, stamped with when it gave it; an older answer never overwrites a newer one, and a copy served by the service worker's cache does not count |
| Waiting to send | the sum of sends still in the queue |
| Available | confirmed minus waiting; the guard for a new send |

The guard is a courtesy. The server may still say no, and when it does the refusal carries the real balance, which the device adopts at once.

## Ordering

The queue drains in strict order: a send that is still retrying blocks the ones behind it. Fieldkit, where visits are independent, drains unordered. Same core, one flag.

## Live updates

`GET /api/v1/events` is a long-lived response. `EventSource` cannot send an `Authorization` header, so the client reads the stream with `fetch` and parses it by hand (`features/wallet/sse.ts`, pure and tested). When the stream cannot be held, the app polls every five seconds and says so. The service worker leaves `Accept: text/event-stream` requests alone; a timeout or a cache would cut a stream that is meant to stay open.

## Map

```
src/
  app/                  router, provider (query client + offline runtime, ordered drain)
  shared/offline/       the core, byte-identical to fieldkit-frontend (CORE_CHECKSUM)
  shared/money.ts       kobo on the wire, naira on screen
  features/auth         sign up, sign in
  features/wallet       balance, history, event stream, stage API
  features/send         guard, intent, sender
  features/stage        the projector view
  features/sync-status  status strip, sync panel
qa/                     Playwright flow that records phone and stage together
```

## Run

```sh
pnpm install
pnpm dev          # :5174, proxies /api to the backend on :8081
pnpm test && pnpm lint && pnpm typecheck && pnpm build
```

Demo recording: `pnpm build && pnpm preview` (:4174), then `cd qa && pnpm test && pnpm render`. Set `WALLET_WEB` and `WALLET_API` to run it against a deployment.

## Deploy

`netlify.toml` serves `dist` and falls back to `index.html`, keeping `sw.js` and `precache.json` uncached. The app calls the Railway API directly (`VITE_API_URL` at build time) because Netlify's proxy rewrites buffer the server-sent event stream; the backend lists the Netlify origin in `CORS_ORIGIN`. Fieldkit, which has no stream, uses the same-origin proxy instead.
