# Deploying Chess King

## Why Cloudflare

Multi-threaded Stockfish needs `SharedArrayBuffer`, which browsers only expose to
cross-origin-isolated pages: the document must be served with
`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
`public/_headers` sets both, plus the CSP. Cloudflare applies `_headers` to static assets.
Hosts that cannot send custom headers (GitHub Pages, a plain static server) leave
`crossOriginIsolated` false, and `src/engine/capabilities.ts` then selects the single-threaded
Stockfish build. Cloudflare is the only deploy target.

## One-time setup (needs a human)

1. Create a Cloudflare API token with the **Edit Cloudflare Workers** template
   (Account: Workers Scripts: Edit).
2. Add repository secrets (Settings, Secrets and variables, Actions):
   - `CLOUDFLARE_API_TOKEN` - the token above.
   - `CLOUDFLARE_ACCOUNT_ID` - from the Cloudflare dashboard sidebar.
3. Add the repository variable `PRODUCTION_URL` (for example
   `https://chess-king.<your-subdomain>.workers.dev`, or your custom domain). The production
   smoke test reads it.
4. Create a `production` environment in GitHub if you want approvals on production deploys
   (the job references it; GitHub creates an empty one on first run).
5. Publish a GitHub release (or run the workflow by hand). The first `wrangler deploy`
   creates the Worker named in `wrangler.jsonc`.

Nothing in the repo contains a secret. The workflows read them from `secrets.*` only.

## What runs

| Event                               | Workflow                | Result                                                                 |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------------- |
| Release published                   | `deploy-cloudflare.yml` | Build, header and size gates, `wrangler deploy`, smoke test            |
| Run by hand (Actions, Run workflow) | `deploy-cloudflare.yml` | Same, from the branch you pick                                         |
| Push / PR                           | `ci.yml`                | Typecheck, lint, tests + coverage, axe, size, headers, Lighthouse, e2e |

Merging to `main` does not deploy. To ship: merge, then publish a release (for example
`gh release create v2.0.0 --target main --generate-notes`).

## Smoke test

`scripts/smoke-deploy.sh <url>` checks that `/` answers 200 (retrying while a deploy
propagates), that COOP, COEP and the CSP headers are present, that the app shell is served,
and that the manifest, `sw.js` and the engine WASM answer 200. Run it by hand against any
URL.

## Local check of the production headers

```bash
npm run build
node scripts/check-headers.mjs        # headers present, inline script hash matches the CSP
node scripts/serve-dist.mjs 4173      # dist/ with the real headers and compression
```

`npm run dev` and `npm run preview` send COOP/COEP from `vite.config.ts` but not the CSP, so
use `serve-dist.mjs` to reproduce a CSP problem.

## Changing the CSP

`public/_headers` documents each directive. Two things to remember:

- The inline theme script in `index.html` is allowed by hash. If you edit it,
  `scripts/check-headers.mjs` prints the new hash to paste into `_headers`.
- `connect-src` is `'self' https: http://localhost:* http://127.0.0.1:*`. Sage (the
  bring-your-own-key coach) calls whatever endpoint the user enters, including a local
  Ollama server on `http://localhost`, so an exact list of hosts cannot work. Scripts stay
  `'self'`-only, so the wider `connect-src` changes where data can go, not what code can run.
